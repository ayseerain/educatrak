<?php

namespace App\Console\Commands;

use App\Models\AuditEntry;
use App\Models\BackupRecord;
use App\Services\BackupSchedule;
use App\Services\DatabaseBackupService;
use Illuminate\Console\Command;

class CheckBackupSchedule extends Command
{
    protected $signature = 'educatrak:check-backup';

    protected $description = 'Record scheduler heartbeat and run any overdue backup window';

    public function handle(BackupSchedule $schedule, DatabaseBackupService $backups): int
    {
        $schedule->tick();
        BackupRecord::query()->where('result', 'running')->where('started_at', '<', now()->subHour())->each(function (BackupRecord $run): void {
            $run->forceFill(['result' => 'failed', 'error' => 'The backup process ended before completing.', 'completed_at' => now()])->save();
            AuditEntry::query()->forceCreate(['user_id' => null, 'action' => 'backup.failed', 'entity_type' => 'backup', 'entity_id' => 'system', 'before' => null, 'after' => ['backup_id' => (string) $run->id, 'trigger' => $run->trigger, 'error' => 'The backup process ended before completing.'], 'ip_address' => null, 'user_agent' => null, 'occurred_at' => now()]);
        });
        if (! $schedule->isDue()) {
            return self::SUCCESS;
        }
        $result = $backups->run('scheduled');
        if ($result === null) {
            return self::SUCCESS;
        }
        if ($result['result'] !== 'succeeded') {
            $this->error((string) $result['error']);

            return self::FAILURE;
        }
        $this->info('Automatic backup completed.');

        return self::SUCCESS;
    }
}
