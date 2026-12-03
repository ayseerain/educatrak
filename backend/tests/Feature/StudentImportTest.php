<?php

namespace Tests\Feature;

use App\Models\Student;
use App\Models\User;
use App\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class StudentImportTest extends TestCase
{
    use RefreshDatabase;

    private User $registrar;

    private int $grade7;

    private int $grade8;

    private int $section7;

    private int $section8;

    protected function setUp(): void
    {
        parent::setUp();
        $this->registrar = User::factory()->create(['role' => UserRole::Registrar]);
        $sortOrder = (int) DB::table('grade_levels')->max('sort_order');
        $this->grade7 = DB::table('grade_levels')->insertGetId(['name' => 'Import Grade 7', 'sort_order' => $sortOrder + 1, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $this->grade8 = DB::table('grade_levels')->insertGetId(['name' => 'Import Grade 8', 'sort_order' => $sortOrder + 2, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $this->section7 = DB::table('sections')->insertGetId(['grade_level_id' => $this->grade7, 'name' => 'Rizal', 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $this->section8 = DB::table('sections')->insertGetId(['grade_level_id' => $this->grade8, 'name' => 'Bonifacio', 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
    }

    public function test_preview_uses_live_records_and_does_not_write(): void
    {
        Student::factory()->create([
            'lrn' => '000000000002',
            'full_name' => 'Existing Sample',
            'grade_level_id' => $this->grade7,
            'section_id' => $this->section7,
            'status' => 'enrolled',
        ]);
        $rows = [
            $this->row(),
            $this->row(['source_row' => 3, 'lrn' => '000000000002', 'full_name' => 'Changed Sample', 'grade_level' => 'Import Grade 8', 'section' => 'Bonifacio']),
        ];

        $response = $this->actingAs($this->registrar)->postJson('/api/students/import/preview', ['rows' => $rows])->assertOk();

        $response->assertJsonPath('data.summary.new', 1)
            ->assertJsonPath('data.summary.updated', 1)
            ->assertJsonPath('data.summary.blocked', 0)
            ->assertJsonPath('data.rowResults.1.status', 'update')
            ->assertJsonPath('data.rowResults.1.proposed.fullName', 'Existing Sample')
            ->assertJsonPath('data.missingStudents', []);
        $this->assertSame(1, Student::query()->count());
        $this->assertSame(0, DB::table('student_import_batches')->count());
        $this->assertSame(0, DB::table('audit_entries')->count());
    }

    public function test_apply_creates_updates_reactivates_and_deactivates_only_selected_students(): void
    {
        $inactive = Student::factory()->create([
            'lrn' => '000000000002',
            'full_name' => 'Returning Sample',
            'grade_level_id' => $this->grade7,
            'section_id' => $this->section7,
            'status' => 'inactive',
        ]);
        $missing = Student::factory()->create([
            'lrn' => '000000000003',
            'full_name' => 'Missing Sample',
            'grade_level_id' => $this->grade7,
            'section_id' => $this->section7,
            'status' => 'enrolled',
        ]);
        $rows = [
            $this->row(),
            $this->row(['source_row' => 3, 'lrn' => '000000000002', 'full_name' => 'Corrected Name Is Not Applied', 'grade_level' => 'Import Grade 8', 'section' => 'Bonifacio']),
        ];
        $preview = $this->actingAs($this->registrar)->postJson('/api/students/import/preview', ['rows' => $rows])->assertOk()->json('data');
        $key = (string) Str::uuid();

        $this->postJson('/api/students/import/apply', [
            'rows' => $rows,
            'previewToken' => $preview['previewToken'],
            'idempotencyKey' => $key,
            'sourceFileName' => 'fictional-roster.csv',
            'inactiveStudentIds' => [(string) $missing->id],
        ])->assertOk()
            ->assertJsonPath('data.created', 1)
            ->assertJsonPath('data.updated', 0)
            ->assertJsonPath('data.reactivated', 1)
            ->assertJsonPath('data.deactivated', 1)
            ->assertJsonPath('data.blocked', 0);

        $this->assertDatabaseHas('students', ['lrn' => '000000000001', 'status' => 'enrolled', 'full_name' => 'Fictional Student']);
        $this->assertDatabaseHas('students', ['id' => $inactive->id, 'lrn' => '000000000002', 'full_name' => 'Returning Sample', 'grade_level_id' => $this->grade8, 'section_id' => $this->section8, 'status' => 'enrolled']);
        $this->assertDatabaseHas('students', ['id' => $missing->id, 'status' => 'inactive']);
        $this->assertDatabaseHas('student_import_batches', ['imported_by' => $this->registrar->id, 'created_count' => 1, 'reactivated_count' => 1, 'deactivated_count' => 1]);

        $this->postJson('/api/students/import/apply', [
            'rows' => $rows,
            'previewToken' => $preview['previewToken'],
            'idempotencyKey' => $key,
            'sourceFileName' => 'fictional-roster.csv',
            'inactiveStudentIds' => [(string) $missing->id],
        ])->assertOk()->assertJsonPath('data.created', 1);
        $this->assertSame(1, DB::table('student_import_batches')->count());

        $this->postJson('/api/students/import/apply', [
            'rows' => [$this->row(['full_name' => 'Different Request'])],
            'previewToken' => $preview['previewToken'],
            'idempotencyKey' => $key,
            'sourceFileName' => 'fictional-roster.csv',
            'inactiveStudentIds' => [(string) $missing->id],
        ])->assertConflict();
        $this->assertSame(1, Student::query()->where('lrn', '000000000001')->count());
    }

    public function test_blocked_row_with_a_valid_lrn_still_prevents_false_missing_detection(): void
    {
        Student::factory()->create([
            'lrn' => '000000000002',
            'full_name' => 'Present But Invalid Sample',
            'grade_level_id' => $this->grade7,
            'section_id' => $this->section7,
            'status' => 'enrolled',
        ]);
        $response = $this->actingAs($this->registrar)->postJson('/api/students/import/preview', [
            'rows' => [$this->row(['lrn' => '000000000002', 'grade_level' => 'Unknown Grade'])],
        ])->assertOk();

        $response->assertJsonPath('data.summary.blocked', 1)
            ->assertJsonPath('data.summary.missing', 0)
            ->assertJsonPath('data.rowResults.0.status', 'blocked');
    }

    public function test_preview_becomes_stale_when_student_records_change(): void
    {
        $rows = [$this->row()];
        $preview = $this->actingAs($this->registrar)->postJson('/api/students/import/preview', ['rows' => $rows])->assertOk()->json('data');
        Student::factory()->create(['lrn' => '000000000009', 'full_name' => 'Concurrent Sample']);

        $this->postJson('/api/students/import/apply', [
            'rows' => $rows,
            'previewToken' => $preview['previewToken'],
            'idempotencyKey' => (string) Str::uuid(),
            'inactiveStudentIds' => [],
        ])->assertConflict();
        $this->assertSame(0, Student::query()->where('lrn', '000000000001')->count());
    }

    public function test_preview_becomes_stale_when_academic_options_change(): void
    {
        $rows = [$this->row()];
        $preview = $this->actingAs($this->registrar)->postJson('/api/students/import/preview', ['rows' => $rows])->assertOk()->json('data');
        DB::table('sections')->where('id', $this->section7)->update(['active' => false]);

        $this->postJson('/api/students/import/apply', [
            'rows' => $rows,
            'previewToken' => $preview['previewToken'],
            'idempotencyKey' => (string) Str::uuid(),
            'inactiveStudentIds' => [],
        ])->assertConflict();
        $this->assertSame(0, Student::query()->where('lrn', '000000000001')->count());
    }

    public function test_only_registrar_can_preview_or_apply_student_imports(): void
    {
        foreach ([UserRole::SuperAdmin, UserRole::Admin, UserRole::Cashier, UserRole::Accounting, UserRole::Auditor] as $role) {
            $user = User::factory()->create(['role' => $role]);
            $this->actingAs($user)->postJson('/api/students/import/preview', ['rows' => [$this->row()]])->assertForbidden();
            $this->actingAs($user)->postJson('/api/students/import/apply', [])->assertForbidden();
        }
    }

    /** @return array{source_row:int,lrn:string,full_name:string,grade_level:string,section:string} */
    private function row(array $overrides = []): array
    {
        return array_merge([
            'source_row' => 2,
            'lrn' => '000000000001',
            'full_name' => 'Fictional Student',
            'grade_level' => 'Import Grade 7',
            'section' => 'Rizal',
        ], $overrides);
    }
}
