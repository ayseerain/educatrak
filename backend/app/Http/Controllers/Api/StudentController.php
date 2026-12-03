<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\UpsertStudentRequest;
use App\Models\GradeLevel;
use App\Models\Guardian;
use App\Models\Section;
use App\Models\Student;
use App\Models\User;
use App\Services\AuditLogger;
use App\Support\CanonicalGradeLevels;
use App\Support\CapabilityMap;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class StudentController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $canViewFinancialContext = CapabilityMap::allows($user->role, 'students.financial.view');
        $filters = $request->validate([
            'query' => ['nullable', 'string', 'max:120'],
            'grade' => ['nullable', 'string', 'max:100'],
            'section' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['enrolled', 'inactive'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'in:10,25,50'],
        ]);
        $students = Student::query()
            ->with(['gradeLevel:id,name', 'section:id,name'])
            ->when($canViewFinancialContext, fn ($query) => $query->withSum(
                ['billingAccounts as current_balance_cents' => fn ($accounts) => $accounts->whereHas('schoolYear', fn ($years) => $years->where('is_current', true))],
                'balance_cents',
            ))
            ->when(isset($filters['query']) && trim($filters['query']) !== '', function ($query) use ($filters): void {
                $search = trim($filters['query']);
                $query->where(function ($matches) use ($search): void {
                    $matches->where('full_name', 'like', "%{$search}%")
                        ->orWhere('lrn', 'like', "%{$search}%");
                });
            })
            ->when(isset($filters['grade']), fn ($query) => $query->whereHas('gradeLevel', fn ($grades) => $grades->where('name', $filters['grade'])))
            ->when(isset($filters['section']), fn ($query) => $query->whereHas('section', fn ($sections) => $sections->where('name', $filters['section'])))
            ->when(isset($filters['status']), fn ($query) => $query->where('status', $filters['status']))
            ->orderBy('full_name')
            ->paginate((int) ($filters['per_page'] ?? 10));

        return response()->json([
            'data' => $students->getCollection()->map(fn (Student $student): array => $this->studentData($student, ! $canViewFinancialContext)),
            'meta' => [
                'currentPage' => $students->currentPage(),
                'lastPage' => $students->lastPage(),
                'total' => $students->total(),
                'perPage' => $students->perPage(),
            ],
        ]);
    }

    public function show(Request $request, Student $student): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $canViewGuardianContacts = CapabilityMap::allows($user->role, 'guardianContact.view');
        $canViewFinancialContext = CapabilityMap::allows($user->role, 'students.financial.view');
        $student->load(['gradeLevel:id,name', 'section:id,name']);
        if ($canViewGuardianContacts) {
            $student->load(['guardians:id,full_name,relationship,email,mobile,email_status,sms_reminder_opted_in,sms_reminder_opted_in_at']);
        }
        if ($canViewFinancialContext) {
            $student->loadSum(
                ['billingAccounts as current_balance_cents' => fn ($accounts) => $accounts->whereHas('schoolYear', fn ($years) => $years->where('is_current', true))],
                'balance_cents',
            );
        }

        return response()->json(['data' => $this->studentData(
            $student,
            ! $canViewFinancialContext,
            $canViewGuardianContacts,
        )]);
    }

    public function store(UpsertStudentRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $student = DB::transaction(function () use ($request): Student {
            $attributes = $this->validatedAttributes($request);
            $attributes['status'] = 'enrolled';
            $student = Student::query()->create($attributes);
            $this->syncGuardian($request, $student, $request->validated());
            $this->auditLogger->record($request, 'student.created', $student, null, $this->studentAuditData($student));

            return $student;
        });

        return response()->json(['data' => $this->studentData($student->load(['gradeLevel:id,name', 'section:id,name']), ! CapabilityMap::allows($user->role, 'students.financial.view'))], 201);
    }

    public function recordOptions(): JsonResponse
    {
        CanonicalGradeLevels::ensure();
        $sections = Section::query()
            ->where('active', true)
            ->whereNull('archived_at')
            ->with('gradeLevel:id,name')
            ->orderBy('name')
            ->get(['id', 'grade_level_id', 'name'])
            ->map(fn (Section $section): array => [
                'id' => (string) $section->id,
                'name' => $section->name,
                'gradeLevel' => $section->gradeLevel?->name,
            ])
            ->values();
        $grades = GradeLevel::query()
            ->where('active', true)
            ->orderBy('sort_order')
            ->get(['id', 'name'])
            ->map(fn (GradeLevel $grade): array => [
                'id' => (string) $grade->id,
                'name' => $grade->name,
                'sections' => Section::query()
                    ->where('grade_level_id', $grade->id)
                    ->where('active', true)
                    ->whereNull('archived_at')
                    ->orderBy('name')
                    ->get(['id', 'name'])
                    ->map(fn (Section $section): array => ['id' => (string) $section->id, 'name' => $section->name])
                    ->values(),
            ])
            ->values();

        return response()->json(['data' => ['grades' => $grades, 'sections' => $sections, 'statuses' => ['enrolled', 'inactive']]]);
    }

    public function update(UpsertStudentRequest $request, Student $student): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $student = DB::transaction(function () use ($request, $student): Student {
            $student = Student::query()->lockForUpdate()->findOrFail($student->id);
            $attributes = $this->validatedAttributes($request, $student);
            $before = $this->studentAuditData($student);
            $student->update($attributes);
            $this->syncGuardian($request, $student, $request->validated());
            $student->refresh();
            $this->auditLogger->record($request, 'student.updated', $student, $before, $this->studentAuditData($student));

            return $student;
        });

        return response()->json(['data' => $this->studentData($student->load(['gradeLevel:id,name', 'section:id,name']), ! CapabilityMap::allows($user->role, 'students.financial.view'))]);
    }

    /** @return array<string, mixed> */
    private function validatedAttributes(UpsertStudentRequest $request, ?Student $student = null): array
    {
        $attributes = $request->validated();
        $section = Section::query()->lockForUpdate()->find($attributes['section_id']);

        if ($section === null) {
            throw ValidationException::withMessages(['section_id' => 'The selected section is unavailable.']);
        }
        if (($section->archived_at !== null || ! $section->active) && ($student === null || (int) $student->section_id !== (int) $section->id)) {
            throw ValidationException::withMessages(['section_id' => 'The selected section is unavailable for new assignments.']);
        }

        return $attributes;
    }

    /** @return array<string, mixed> */
    private function studentAuditData(Student $student): array
    {
        return $student->only(['lrn', 'full_name', 'grade_level_id', 'section_id', 'status']);
    }

    /** @param array<string, mixed> $input */
    private function syncGuardian(Request $request, Student $student, array $input): void
    {
        if (blank($input['guardian_name'] ?? null) || blank($input['guardian_relationship'] ?? null)) {
            return;
        }

        $guardianId = $input['guardian_id'] ?? null;
        $guardian = $guardianId === null
            ? null
            : $student->guardians()->whereKey($guardianId)->first();

        if ($guardianId !== null && $guardian === null) {
            throw ValidationException::withMessages(['guardian_id' => 'The selected guardian is not linked to this student.']);
        }

        if ($guardian === null && $student->guardians()->exists()) {
            throw ValidationException::withMessages([
                'guardian_id' => 'Select the guardian association to update; existing guardians are never chosen automatically.',
            ]);
        }

        $guardian ??= new Guardian;
        $isNewGuardian = ! $guardian->exists;
        $previousSmsOptIn = (bool) $guardian->sms_reminder_opted_in;
        $previousSmsOptInAt = $guardian->sms_reminder_opted_in_at?->toISOString();
        $previousMobile = $guardian->mobile;
        $relationship = trim((string) $input['guardian_relationship']);
        $guardian->fill([
            'full_name' => trim((string) $input['guardian_name']),
            'email' => filled($input['guardian_email'] ?? null) ? trim((string) $input['guardian_email']) : null,
            'mobile' => filled($input['guardian_mobile'] ?? null) ? trim((string) $input['guardian_mobile']) : null,
        ]);
        if (array_key_exists('guardian_sms_reminder_opted_in', $input)) {
            $smsOptedIn = (bool) $input['guardian_sms_reminder_opted_in'] && filled($input['guardian_mobile'] ?? null);
            $guardian->sms_reminder_opted_in = $smsOptedIn;
            $guardian->sms_reminder_opted_in_at = $smsOptedIn
                ? (($previousSmsOptIn && $previousMobile === $guardian->mobile) ? $guardian->sms_reminder_opted_in_at : now())
                : null;
        } elseif ($previousMobile !== $guardian->mobile) {
            $guardian->sms_reminder_opted_in = false;
            $guardian->sms_reminder_opted_in_at = null;
        }
        $changedContactFields = $isNewGuardian ? [] : array_keys($guardian->getDirty());
        $affectedStudentIds = $changedContactFields === []
            ? []
            : $guardian->assertSharedContactChangeConfirmed((bool) ($input['confirm_shared_contact_update'] ?? false));
        if ($isNewGuardian || $guardian->isDirty('email')) {
            $guardian->email_status = filled($guardian->email) ? 'unverified' : 'missing';
        }
        if ($isNewGuardian) {
            $guardian->relationship = $relationship;
        }
        $guardian->save();

        if ($isNewGuardian) {
            // The student has no other guardian here, so the new link must be the primary one.
            $student->guardians()->attach($guardian->id, ['is_primary' => true, 'relationship' => $relationship]);
            $this->auditLogger->record($request, 'guardian.created', $guardian, null, [
                'student_id' => (string) $student->id,
                'guardian_id' => (string) $guardian->id,
                'relationship' => $relationship,
                'sms_reminder_opted_in' => (bool) $guardian->sms_reminder_opted_in,
                'sms_reminder_opted_in_at' => $guardian->sms_reminder_opted_in_at?->toISOString(),
            ]);

            return;
        }

        $previousRelationship = $student->guardians()->whereKey($guardian->id)->first()?->pivot->relationship;
        $student->guardians()->updateExistingPivot($guardian->id, ['relationship' => $relationship]);
        if ($changedContactFields !== [] || $previousRelationship !== $relationship) {
            $after = [
                'student_id' => (string) $student->id,
                'guardian_id' => (string) $guardian->id,
                'relationship' => $relationship,
                'changed_contact_fields' => $changedContactFields,
            ];
            if (count($affectedStudentIds) > 1) {
                $after['affected_student_ids'] = $affectedStudentIds;
            }
            $this->auditLogger->record($request, 'guardian.updated', $guardian, [
                'student_id' => (string) $student->id,
                'guardian_id' => (string) $guardian->id,
                'relationship' => $previousRelationship,
            ], $after);
        }
        if ($previousSmsOptIn !== (bool) $guardian->sms_reminder_opted_in
            || $previousSmsOptInAt !== $guardian->sms_reminder_opted_in_at?->toISOString()) {
            $this->auditLogger->record($request, 'guardian.sms_reminder_consent_updated', $guardian, [
                'sms_reminder_opted_in' => $previousSmsOptIn,
                'sms_reminder_opted_in_at' => $previousSmsOptInAt,
            ], [
                'sms_reminder_opted_in' => (bool) $guardian->sms_reminder_opted_in,
                'sms_reminder_opted_in_at' => $guardian->sms_reminder_opted_in_at?->toISOString(),
            ]);
        }
    }

    /** @return array<string, mixed> */
    private function studentData(Student $student, bool $limited, bool $includeGuardians = false): array
    {
        $data = [
            'id' => (string) $student->id,
            'lrn' => $student->lrn,
            'fullName' => $student->full_name,
            'gradeLevel' => $student->gradeLevel?->name,
            'section' => $student->section?->name,
            'status' => $student->status,
        ];
        if (! $limited) {
            $data['balanceCents'] = (int) ($student->current_balance_cents ?? 0);
        }
        if ($includeGuardians) {
            $data['guardians'] = $student->guardians->map(fn ($guardian): array => [
                'id' => (string) $guardian->id,
                'fullName' => $guardian->full_name,
                'relationship' => $guardian->pivot->relationship ?? $guardian->relationship,
                'isPrimary' => (bool) $guardian->pivot->is_primary,
                'email' => $guardian->email,
                'mobile' => $guardian->mobile,
                'emailStatus' => $guardian->email_status,
                'smsReminderOptedIn' => (bool) $guardian->sms_reminder_opted_in,
                'smsReminderOptedInAt' => $guardian->sms_reminder_opted_in_at?->toISOString(),
            ])->values();
        }

        return $data;
    }
}
