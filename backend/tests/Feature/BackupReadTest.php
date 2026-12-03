<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\BackupSchedule;
use App\UserRole;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Process\PendingProcess;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Tests\TestCase;

class BackupReadTest extends TestCase
{
    use RefreshDatabase;

    private string $temporaryRoot;

    protected function setUp(): void
    {
        parent::setUp();
        $this->temporaryRoot = sys_get_temp_dir().DIRECTORY_SEPARATOR.'educatrak-backup-test-'.bin2hex(random_bytes(6));
        File::ensureDirectoryExists($this->temporaryRoot);
    }

    protected function tearDown(): void
    {
        CarbonImmutable::setTestNow();
        File::deleteDirectory($this->temporaryRoot);
        parent::tearDown();
    }

    public function test_backup_overview_is_available_to_the_two_read_roles_and_redacts_paths(): void
    {
        $path = sys_get_temp_dir().DIRECTORY_SEPARATOR.'educatrak-fictional-backup-'.bin2hex(random_bytes(6));
        self::assertTrue(mkdir($path));
        $locationId = DB::table('backup_locations')->insertGetId([
            'label' => 'Fictional test drive', 'path' => $path, 'normalized_path_hash' => hash('sha256', $path),
            'enabled' => true, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $backupId = DB::table('backup_records')->insertGetId([
            'trigger' => 'manual', 'result' => 'succeeded', 'size_bytes' => 2048,
            'file_name' => 'educatrak-2026-12-03_at_16-00.zip', 'checksum_sha256' => str_repeat('a', 64),
            'started_at' => now()->subMinute(), 'completed_at' => now(), 'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('backup_location_results')->insert([
            'backup_record_id' => $backupId, 'backup_location_id' => $locationId, 'result' => 'succeeded',
            'file_name' => 'educatrak-2026-12-03_at_16-00.zip', 'relative_path' => '.educatrak/backups/2026/12/educatrak-2026-12-03_at_16-00.zip',
            'size_bytes' => 2048, 'checksum_sha256' => str_repeat('a', 64), 'created_at' => now(), 'updated_at' => now(),
        ]);

        foreach ([UserRole::Admin, UserRole::SuperAdmin] as $role) {
            $response = $this->actingAs(User::factory()->create(['role' => $role]))->getJson('/api/backups')->assertOk()
                ->assertJsonPath('data.latest.id', (string) $backupId)
                ->assertJsonPath('data.latest.destinations.0.result', 'succeeded')
                ->assertJsonPath('data.schedule.schedulerRunning', false);
            $this->assertStringNotContainsString($path, $response->getContent());
        }

        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $response = $this->actingAs($admin)->getJson('/api/backups')->assertOk();
        $this->assertSame($path, $response->json('data.locations.0.path'));
        rmdir($path);
    }

    public function test_only_administrator_can_manage_backup_routes(): void
    {
        foreach ([UserRole::SuperAdmin, UserRole::Accounting, UserRole::Cashier, UserRole::Registrar, UserRole::Auditor] as $role) {
            $user = User::factory()->create(['role' => $role]);
            $this->actingAs($user)->postJson('/api/backups')->assertForbidden();
            $this->actingAs($user)->getJson('/api/backups/folders')->assertForbidden();
            $this->actingAs($user)->getJson('/api/settings/backup')->assertForbidden();
        }

        $this->actingAs(User::factory()->create(['role' => UserRole::Admin]))
            ->getJson('/api/settings/backup')->assertOk()->assertJsonPath('data.time', '16:00')->assertJsonPath('data.signOutBackup', true);
    }

    public function test_manual_attempt_without_locations_is_recorded_as_a_failure(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);

        $this->actingAs($admin)->postJson('/api/backups')->assertStatus(500)->assertJsonPath('data.result', 'failed');

        $this->assertDatabaseHas('backup_records', ['trigger' => 'manual', 'requested_by' => $admin->id, 'result' => 'failed']);
        $this->assertDatabaseHas('audit_entries', ['action' => 'backup.started', 'user_id' => $admin->id]);
        $this->assertDatabaseHas('audit_entries', ['action' => 'backup.failed', 'user_id' => $admin->id]);
    }

    public function test_manual_backup_writes_and_validates_an_archive_and_records_its_destination(): void
    {
        $destination = $this->temporaryRoot.DIRECTORY_SEPARATOR.'fictional-drive';
        File::ensureDirectoryExists($destination);
        $dumpTool = $this->temporaryRoot.DIRECTORY_SEPARATOR.'fictional-mysqldump.exe';
        File::put($dumpTool, 'test double');
        $sql = "-- MySQL dump\nCREATE TABLE fictional_records (id INT);\n-- Dump completed on 2026-12-03\n";
        config([
            'educatrak.backup.connection' => 'mysql',
            'educatrak.backup.mysqldump_path' => $dumpTool,
            'database.connections.mysql.database' => 'fictional_educatrak',
            'database.connections.mysql.username' => 'fictional_backup_user',
            'database.connections.mysql.password' => 'fictional_test_secret',
        ]);
        Process::fake(function (PendingProcess $process) use ($sql) {
            $command = (array) $process->command;
            if (str_ends_with(strtolower((string) ($command[0] ?? '')), 'fsutil.exe')) {
                return Process::result('Drive type is fixed drive');
            }
            if (in_array('--version', $command, true)) {
                return Process::result('mysqldump  Ver 8.4 Distrib MySQL Community Server');
            }
            foreach ($command as $argument) {
                if (str_starts_with($argument, '--result-file=')) {
                    file_put_contents(substr($argument, strlen('--result-file=')), $sql);
                }
            }

            return Process::result();
        });
        $admin = User::factory()->create(['role' => UserRole::Admin]);

        $this->actingAs($admin)->postJson('/api/backups/locations', ['label' => 'Fictional USB', 'path' => $destination])->assertCreated();
        $response = $this->actingAs($admin)->postJson('/api/backups')->assertCreated()->assertJsonPath('data.result', 'succeeded');

        $archives = glob($destination.DIRECTORY_SEPARATOR.'.educatrak'.DIRECTORY_SEPARATOR.'backups'.DIRECTORY_SEPARATOR.'*'.DIRECTORY_SEPARATOR.'*'.DIRECTORY_SEPARATOR.'*.zip') ?: [];
        self::assertCount(1, $archives);
        $file = $archives[0];
        self::assertSame($response->json('data.checksumSha256'), hash_file('sha256', $file));
        $archive = new \ZipArchive;
        self::assertSame(true, $archive->open($file, \ZipArchive::RDONLY));
        self::assertSame(2, $archive->numFiles);
        self::assertSame($sql, $archive->getFromName('educatrak.sql'));
        $manifest = json_decode((string) $archive->getFromName('manifest.json'), true, flags: JSON_THROW_ON_ERROR);
        self::assertSame('EducatraK', $manifest['app']);
        self::assertSame(hash('sha256', $sql), $manifest['database']['sha256']);
        $archive->close();
        $this->assertDatabaseHas('backup_location_results', ['backup_record_id' => $response->json('data.id'), 'result' => 'succeeded', 'checksum_sha256' => $response->json('data.checksumSha256')]);
        Process::assertRan(fn (PendingProcess $process): bool => ! str_contains(implode(' ', (array) $process->command), 'fictional_test_secret')
            && in_array('--single-transaction', (array) $process->command, true)
            && in_array('--set-gtid-purged=OFF', (array) $process->command, true));
    }

    public function test_enabled_signout_backup_uses_the_shared_service_for_all_six_roles(): void
    {
        foreach (UserRole::cases() as $role) {
            $user = User::factory()->create(['role' => $role]);
            $this->actingAs($user)->postJson('/api/auth/logout')->assertNoContent();
            $this->assertDatabaseHas('backup_records', ['trigger' => 'signout', 'requested_by' => $user->id, 'result' => 'failed']);
        }
    }

    public function test_schedule_catches_up_only_once_per_latest_elapsed_daily_window(): void
    {
        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-12-03 15:00:00', 'Asia/Manila'));
        Cache::flush();
        $schedule = app(BackupSchedule::class);

        $this->assertTrue($schedule->isDue(), 'The prior day schedule is overdue before today’s configured time.');
        $summary = $schedule->summary();
        $this->assertTrue($summary['missed']);
        $this->assertSame('2026-12-02T16:00:00+08:00', $summary['nextAt']);

        DB::table('backup_records')->insert([
            'trigger' => 'signout', 'result' => 'failed', 'started_at' => '2026-12-02 16:30:00',
            'completed_at' => '2026-12-02 16:31:00', 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->assertFalse($schedule->isDue(), 'A failed sign-out attempt counts for that window and must not be retried every minute.');
        $this->assertSame('2026-12-03T16:00:00+08:00', $schedule->summary()['nextAt']);

        $schedule->tick();
        $this->assertTrue($schedule->summary()['schedulerRunning']);
        CarbonImmutable::setTestNow();
    }
}
