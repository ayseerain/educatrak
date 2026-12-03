<?php

namespace App\Services;

use App\Models\GradeLevel;
use App\Models\SchoolYear;
use App\Models\Section;
use App\Models\Student;
use App\Models\StudentImportBatch;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class StudentImportService
{
    private const ROW_LIMIT = 5000;
    private const PREVIEW_TTL_SECONDS = 900;

    public function __construct(private readonly AuditLogger $auditLogger) {}

    /** @param list<array{source_row:int,lrn:string,full_name:string,grade_level:string,section:string}> $rows */
    public function preview(array $rows, int $actorId): array
    {
        $evaluation = $this->evaluate($rows);
        $token = Crypt::encryptString(json_encode([
            'actor' => $actorId,
            'rows' => $this->rowsHash($rows),
            'roster' => $this->rosterHash(),
            'academics' => $this->academicHash(),
            'expires' => now()->addSeconds(self::PREVIEW_TTL_SECONDS)->timestamp,
        ], JSON_THROW_ON_ERROR));

        return [
            ...$evaluation,
            'previewToken' => $token,
            'expiresInSeconds' => self::PREVIEW_TTL_SECONDS,
        ];
    }

    /** @param list<array{source_row:int,lrn:string,full_name:string,grade_level:string,section:string}> $rows
     *  @param list<int> $inactiveStudentIds
     */
    public function apply(array $rows, array $inactiveStudentIds, string $idempotencyKey, ?string $fileName, int $actorId, string $previewToken): array
    {
        $selectedIds = array_values(array_unique(array_map('intval', $inactiveStudentIds)));
        sort($selectedIds, SORT_NUMERIC);
        $requestHash = hash('sha256', json_encode([$this->rowsHash($rows), $selectedIds], JSON_THROW_ON_ERROR));
        $existing = StudentImportBatch::query()
            ->where('imported_by', $actorId)
            ->where('idempotency_key', $idempotencyKey)
            ->first();
        if ($existing !== null) {
            if (! hash_equals((string) $existing->request_hash, $requestHash)) {
                abort(409, 'This idempotency key was already used for a different import request. Preview the list again before applying it.');
            }

            return $existing->result ?? [];
        }

        $claims = $this->assertFreshPreview($previewToken, $rows, $actorId);
        $evaluation = $this->evaluate($rows);
        $eligibleMissing = collect($evaluation['missingStudents'])->keyBy(fn (array $student): int => (int) $student['id']);
        foreach ($selectedIds as $studentId) {
            if (! $eligibleMissing->has($studentId)) {
                throw ValidationException::withMessages(['inactive_student_ids' => 'One or more selected students are no longer eligible. Preview the list again.']);
            }
        }
        if ($evaluation['summary']['valid'] === 0 && $selectedIds === []) {
            throw ValidationException::withMessages(['rows' => 'There are no valid student rows or selected status changes to apply.']);
        }

        try {
            return DB::transaction(function () use ($rows, $selectedIds, $idempotencyKey, $requestHash, $fileName, $actorId, $evaluation, $claims): array {
            // Lock all student rows for the short apply transaction. The preview token already
            // rejects a roster changed since preview; this lock closes the check/write race.
            $lockedStudents = Student::query()->orderBy('id')->lockForUpdate()->get()->keyBy('lrn');
            if (! hash_equals((string) $claims['roster'], $this->lockedRosterHash($lockedStudents))) {
                abort(409, 'Student records changed while the import was starting. Preview the list again before applying it.');
            }
            if (! hash_equals((string) $claims['academics'], $this->academicHash(lock: true))) {
                abort(409, 'Grade or section options changed while the import was starting. Preview the list again before applying it.');
            }

            $timestamp = now();
            $currentYear = SchoolYear::query()->where('is_current', true)->orderBy('id')->get();
            $yearId = $currentYear->count() === 1 ? $currentYear->first()->id : null;
            $batch = StudentImportBatch::query()->create([
                'uuid' => (string) Str::uuid(),
                'imported_by' => $actorId,
                'school_year_id' => $yearId,
                'source_filename' => $fileName === null ? null : mb_substr(basename(str_replace('\\', '/', $fileName)), 0, 255),
                'idempotency_key' => $idempotencyKey,
                'request_hash' => $requestHash,
                'status' => 'applied',
                'total_rows' => count($rows),
                'blocked_count' => $evaluation['summary']['blocked'],
                'applied_at' => $timestamp,
                'result' => [],
            ]);

            $created = $updated = $reactivated = $unchanged = 0;
            foreach ($evaluation['validRows'] as $row) {
                /** @var Student|null $student */
                $student = $lockedStudents->get($row['lrn']);
                if ($student === null) {
                    $student = Student::query()->create([
                        'lrn' => $row['lrn'],
                        'full_name' => $row['full_name'],
                        'grade_level_id' => $row['grade_level_id'],
                        'section_id' => $row['section_id'],
                        'status' => 'enrolled',
                    ]);
                    $created++;
                    $this->auditLogger->record(request(), 'student.created', $student, null, [
                        'grade_level_id' => $student->grade_level_id,
                        'section_id' => $student->section_id,
                        'status' => $student->status,
                        'source' => 'student_masterlist_import',
                    ]);

                    continue;
                }

                $before = [
                    'grade_level_id' => $student->grade_level_id,
                    'section_id' => $student->section_id,
                    'status' => $student->status,
                ];
                $student->grade_level_id = $row['grade_level_id'];
                $student->section_id = $row['section_id'];
                $wasInactive = $student->status === 'inactive';
                if ($wasInactive) {
                    $student->status = 'enrolled';
                }
                if ($student->isDirty()) {
                    $student->save();
                    if ($wasInactive) {
                        $reactivated++;
                    } else {
                        $updated++;
                    }
                    $this->auditLogger->record(request(), $before['status'] !== $student->status ? 'student.status_changed' : 'student.updated', $student, $before, [
                        'grade_level_id' => $student->grade_level_id,
                        'section_id' => $student->section_id,
                        'status' => $student->status,
                        'source' => 'student_masterlist_import',
                    ]);
                } else {
                    $unchanged++;
                }
            }

            $deactivated = 0;
            if ($selectedIds !== []) {
                $candidates = Student::query()->whereIn('id', $selectedIds)->where('status', 'enrolled')->lockForUpdate()->get();
                if ($candidates->count() !== count($selectedIds)) {
                    throw ValidationException::withMessages(['inactive_student_ids' => 'A selected student changed while the import was being applied. Preview the list again.']);
                }
                foreach ($candidates as $student) {
                    $before = ['status' => $student->status];
                    $student->status = 'inactive';
                    $student->save();
                    $deactivated++;
                    $this->auditLogger->record(request(), 'student.status_changed', $student, $before, [
                        'status' => 'inactive',
                        'source' => 'student_masterlist_import',
                    ]);
                }
            }

            $result = [
                'batchId' => $batch->uuid,
                'created' => $created,
                'updated' => $updated,
                'reactivated' => $reactivated,
                'deactivated' => $deactivated,
                'unchanged' => $unchanged,
                'blocked' => $evaluation['summary']['blocked'],
                'guardianChanges' => 0,
            ];
            $batch->update([
                'created_count' => $created,
                'updated_count' => $updated,
                'reactivated_count' => $reactivated,
                'deactivated_count' => $deactivated,
                'unchanged_count' => $unchanged,
                'result' => $result,
            ]);
            $this->auditLogger->record(request(), 'student.import.applied', $batch, null, [
                'total_rows' => count($rows),
                'created' => $created,
                'updated' => $updated,
                'reactivated' => $reactivated,
                'deactivated' => $deactivated,
                'unchanged' => $unchanged,
                'blocked' => $evaluation['summary']['blocked'],
                'guardian_changes' => 0,
            ]);

            return $result;
            }, 3);
        } catch (\Illuminate\Database\QueryException $exception) {
            $replayed = StudentImportBatch::query()->where('imported_by', $actorId)->where('idempotency_key', $idempotencyKey)->first();
            if ($replayed !== null) {
                if (! hash_equals((string) $replayed->request_hash, $requestHash)) {
                    abort(409, 'This idempotency key was already used for a different import request. Preview the list again before applying it.');
                }

                return $replayed->result ?? [];
            }

            if (in_array((string) ($exception->errorInfo[0] ?? $exception->getCode()), ['23000', '23505'], true)) {
                abort(409, 'A student record changed while the import was being applied. Preview the list again before applying it.');
            }

            throw $exception;
        }
    }

    /** @param list<array{source_row:int,lrn:string,full_name:string,grade_level:string,section:string}> $rows */
    private function evaluate(array $rows): array
    {
        $validLrns = [];
        foreach ($rows as $row) {
            $lrn = trim($row['lrn']);
            if (preg_match('/^\d{12}$/', $lrn) === 1) {
                $validLrns[] = $lrn;
            }
        }
        $counts = array_count_values($validLrns);
        $presentLrns = array_values(array_unique($validLrns));
        $students = Student::query()->with(['gradeLevel:id,name', 'section:id,name'])->get()->keyBy('lrn');
        $grades = GradeLevel::query()->where('active', true)->get(['id', 'name'])->keyBy('name');
        $sections = Section::query()->where('active', true)->whereNull('archived_at')->get(['id', 'grade_level_id', 'name']);
        $rowResults = [];
        $validRows = [];
        $blocked = 0;
        $summary = ['total' => count($rows), 'valid' => 0, 'new' => 0, 'updated' => 0, 'reactivated' => 0, 'unchanged' => 0, 'blocked' => 0];

        foreach ($rows as $row) {
            $sourceRow = $row['source_row'];
            $lrn = trim($row['lrn']);
            $fullName = $this->clean($row['full_name']);
            $gradeName = $this->clean($row['grade_level']);
            $sectionName = $this->clean($row['section']);
            $errors = [];
            if (preg_match('/^\d{12}$/', $lrn) !== 1) {
                $errors[] = ['field' => 'lrn', 'message' => 'LRN must contain exactly 12 digits stored as text.'];
            } elseif (($counts[$lrn] ?? 0) > 1) {
                $errors[] = ['field' => 'lrn', 'message' => 'This LRN appears more than once in the file.'];
            }
            if ($fullName === '' || mb_strlen($fullName) > 255) {
                $errors[] = ['field' => 'full_name', 'message' => $fullName === '' ? 'Student name is required.' : 'Student name must be 255 characters or fewer.'];
            }
            $grade = $grades->get($gradeName);
            if ($grade === null) {
                $errors[] = ['field' => 'grade_level', 'message' => 'Choose a grade level that matches an active school grade.'];
            }
            if ($sectionName === '' || mb_strlen($sectionName) > 100) {
                $errors[] = ['field' => 'section', 'message' => 'Section is required and must be 100 characters or fewer.'];
            }
            $matchingSections = $grade === null ? collect() : $sections->where('grade_level_id', $grade->id)->where('name', $sectionName)->values();
            if ($sectionName !== '' && $grade !== null && $matchingSections->count() !== 1) {
                $errors[] = ['field' => 'section', 'message' => $matchingSections->isEmpty() ? 'This section is not active under the selected grade.' : 'This section name is ambiguous for the selected grade.'];
            }
            $section = $matchingSections->first();
            $existing = preg_match('/^\d{12}$/', $lrn) === 1 ? $students->get($lrn) : null;
            $record = [
                'sourceRow' => $sourceRow,
                'lrn' => $lrn,
                'fullName' => $fullName,
                'incoming' => [
                    'fullName' => $fullName,
                    'gradeLevel' => $gradeName,
                    'section' => $sectionName,
                ],
                'errors' => $errors,
                'current' => $existing === null ? null : [
                    'fullName' => $existing->full_name,
                    'gradeLevel' => $existing->gradeLevel?->name,
                    'section' => $existing->section?->name,
                    'status' => $existing->status,
                ],
                'proposed' => [
                    'fullName' => $existing?->full_name ?? $fullName,
                    'gradeLevel' => $errors === [] ? $gradeName : ($existing?->gradeLevel?->name ?? $gradeName),
                    'section' => $errors === [] ? $sectionName : ($existing?->section?->name ?? $sectionName),
                    'status' => $existing?->status === 'inactive' ? 'enrolled' : ($existing?->status ?? 'enrolled'),
                ],
            ];
            if ($errors !== []) {
                $record['status'] = 'blocked';
                $blocked++;
                $rowResults[] = $record;

                continue;
            }

            $normalized = [
                'source_row' => $sourceRow,
                'lrn' => $lrn,
                'full_name' => $fullName,
                'grade_level_id' => (int) $grade->id,
                'section_id' => (int) $section->id,
            ];
            $validRows[] = $normalized;
            if ($existing === null) {
                $record['status'] = 'new';
                $summary['new']++;
            } elseif ($existing->status === 'inactive') {
                $record['status'] = 'reactivate';
                $summary['reactivated']++;
            } elseif ((int) $existing->grade_level_id !== (int) $grade->id || (int) $existing->section_id !== (int) $section->id) {
                $record['status'] = 'update';
                $summary['updated']++;
            } else {
                $record['status'] = 'unchanged';
                $summary['unchanged']++;
            }
            $rowResults[] = $record;
        }

        $missing = Student::query()->with(['gradeLevel:id,name', 'section:id,name'])
            ->where('status', 'enrolled')
            ->whereNotIn('lrn', $presentLrns === [] ? [''] : $presentLrns)
            ->orderBy('full_name')
            ->get()
            ->map(fn (Student $student): array => [
                'id' => (string) $student->id,
                'fullName' => $student->full_name,
                'lrn' => $student->lrn,
                'gradeLevel' => $student->gradeLevel?->name,
                'section' => $student->section?->name,
                'status' => $student->status,
            ])
            ->values()
            ->all();
        $summary['valid'] = count($validRows);
        $summary['blocked'] = $blocked;
        $summary['missing'] = count($missing);

        return ['summary' => $summary, 'rowResults' => $rowResults, 'missingStudents' => $missing, 'validRows' => $validRows];
    }

    private function assertFreshPreview(string $token, array $rows, int $actorId): array
    {
        try {
            $claims = json_decode(Crypt::decryptString($token), true, flags: JSON_THROW_ON_ERROR);
        } catch (\Throwable) {
            throw ValidationException::withMessages(['previewToken' => 'This preview is invalid. Preview the list again.']);
        }
        if (($claims['actor'] ?? null) !== $actorId
            || ($claims['expires'] ?? 0) < now()->timestamp
            || ! hash_equals((string) ($claims['rows'] ?? ''), $this->rowsHash($rows))
            || ! hash_equals((string) ($claims['roster'] ?? ''), $this->rosterHash())
            || ! hash_equals((string) ($claims['academics'] ?? ''), $this->academicHash())) {
            abort(409, 'Student records changed or the preview expired. Preview the list again before applying it.');
        }

        return $claims;
    }

    private function rowsHash(array $rows): string
    {
        return hash('sha256', json_encode($rows, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
    }

    private function rosterHash(): string
    {
        $snapshot = Student::query()->orderBy('id')->get(['id', 'lrn', 'full_name', 'grade_level_id', 'section_id', 'status'])
            ->map(fn (Student $student): array => [$student->id, $student->lrn, $student->full_name, $student->grade_level_id, $student->section_id, $student->status])
            ->all();

        return hash('sha256', json_encode($snapshot, JSON_THROW_ON_ERROR));
    }

    private function academicHash(bool $lock = false): string
    {
        $gradesQuery = GradeLevel::query()->where('active', true)->orderBy('id');
        $sectionsQuery = Section::query()->where('active', true)->whereNull('archived_at')->orderBy('id');
        if ($lock) {
            $gradesQuery->lockForUpdate();
            $sectionsQuery->lockForUpdate();
        }
        $grades = $gradesQuery->get(['id', 'name', 'active'])
            ->map(fn (GradeLevel $grade): array => [$grade->id, $grade->name, $grade->active])
            ->all();
        $sections = $sectionsQuery->get(['id', 'grade_level_id', 'name', 'active', 'archived_at'])
            ->map(fn (Section $section): array => [$section->id, $section->grade_level_id, $section->name, $section->active, $section->archived_at])
            ->all();

        return hash('sha256', json_encode([$grades, $sections], JSON_THROW_ON_ERROR));
    }

    /** @param Collection<int, Student> $students */
    private function lockedRosterHash(Collection $students): string
    {
        $snapshot = $students->sortBy('id')->map(fn (Student $student): array => [
            $student->id,
            $student->lrn,
            $student->full_name,
            $student->grade_level_id,
            $student->section_id,
            $student->status,
        ])->values()->all();

        return hash('sha256', json_encode($snapshot, JSON_THROW_ON_ERROR));
    }

    private function clean(string $value): string
    {
        return trim($value);
    }
}
