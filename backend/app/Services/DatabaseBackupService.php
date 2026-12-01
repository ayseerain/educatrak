<?php

namespace App\Services;

use App\Models\AuditEntry;
use App\Models\BackupRecord;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/**
 * One local MySQL/MariaDB backup path shared by the daily schedule and the Administrator's manual request
 * (SRS v3.0, owner decision 2026-11-23). Writes a temporary file, checks it, then renames it.
 * Never exposes credentials, absolute paths, or raw tool output in history or audit records.
 */
class DatabaseBackupService
{
    public const LockName = 'educatrak-database-backup';

    /**
     * Configuration check for the manual "Run backup now" control. Null means the executor is
     * configured; it does not prove a dump has succeeded (see backup history for that).
     */
    public function unavailableReason(): ?string
    {
        try {
            $this->destination();
            $this->connection();
        } catch (RuntimeException $exception) {
            return $exception->getMessage();
        }
        if (! is_file((string) config('educatrak.backup.mysqldump_path'))) {
            return 'The backup tool path is not configured as a full path to an existing mysqldump executable.';
        }

        return null;
    }

    /** Free space at the destination, for capacity monitoring; null when unknown. */
    public function destinationFreeBytes(): ?int
    {
        try {
            $free = disk_free_space($this->destination());
        } catch (RuntimeException) {
            return null;
        }

        return $free === false ? null : (int) $free;
    }

    /** The configured folder is disclosed only by the controller to backup managers. */
    public function configuredDestinationPath(): ?string
    {
        $configured = (string) config('educatrak.backup.destination');
        if ($configured === '') {
            return null;
        }

        return realpath($configured) ?: $configured;
    }

    /** Returns null when another backup holds the shared lock. */
    public function run(string $trigger, ?User $requestedBy = null): ?BackupRecord
    {
        $timeout = (int) config('educatrak.backup.timeout_seconds');
        $lock = Cache::lock(self::LockName, $timeout + 60);
        if (! $lock->get()) {
            return null;
        }

        try {
            return $this->backUp($trigger, $requestedBy, $timeout);
        } finally {
            $lock->release();
        }
    }

    private function backUp(string $trigger, ?User $requestedBy, int $timeout): BackupRecord
    {
        $startedAt = now();
        $temporaryPath = null;
        $credentialsPath = null;

        try {
            $destination = $this->destination();
            $connection = $this->connection();
            $fileName = 'educatrak-'.now('Asia/Manila')->format('Ymd-His').'-'.Str::lower(Str::random(8)).'.sql';
            $finalPath = $destination.DIRECTORY_SEPARATOR.$fileName;
            $temporaryPath = $finalPath.'.partial';
            $credentialsPath = $this->writeCredentialsFile($connection);
            $dumpTool = (string) config('educatrak.backup.mysqldump_path');

            $result = Process::timeout($timeout)->run([
                $dumpTool,
                '--defaults-extra-file='.$credentialsPath,
                '--single-transaction',
                '--routines',
                '--triggers',
                '--hex-blob',
                '--no-tablespaces',
                ...$this->gtidOptions($dumpTool),
                '--result-file='.$temporaryPath,
                (string) $connection['database'],
            ]);
            if ($result->failed()) {
                // Raw tool output is never stored; only a fixed hint for the common privilege failure.
                $hint = str_contains($result->errorOutput(), 'Access denied')
                    ? ' The database account lacks a privilege the backup tool needs (see the backup guide).'
                    : '';
                throw new RuntimeException('The backup tool exited with code '.($result->exitCode() ?? 'unknown').'.'.$hint);
            }
            $size = is_file($temporaryPath) ? (int) filesize($temporaryPath) : 0;
            if ($size === 0 || ! $this->dumpCompleted($temporaryPath)) {
                throw new RuntimeException('The backup file was empty or incomplete.');
            }
            $checksum = hash_file('sha256', $temporaryPath);
            if (! rename($temporaryPath, $finalPath)) {
                throw new RuntimeException('The backup file could not be finalized.');
            }
            $temporaryPath = null;
            $this->rotate($destination);

            return $this->record($trigger, $requestedBy, $startedAt, 'succeeded', null, $size, $fileName, $checksum);
        } catch (Throwable $exception) {
            $message = $exception instanceof RuntimeException ? $exception->getMessage() : 'The backup could not be completed.';

            return $this->record($trigger, $requestedBy, $startedAt, 'failed', $message);
        } finally {
            foreach ([$temporaryPath, $credentialsPath] as $path) {
                if ($path !== null && is_file($path)) {
                    @unlink($path);
                }
            }
        }
    }

    /** MariaDB's dump tool can be named mysqldump even when Laravel uses the mysql driver. */
    private function gtidOptions(string $dumpTool): array
    {
        $version = Process::timeout(10)->run([$dumpTool, '--version']);
        if ($version->failed()) {
            throw new RuntimeException('The backup tool version could not be checked.');
        }

        $identity = strtolower($version->output().' '.$version->errorOutput());
        if (str_contains($identity, 'mariadb')) {
            return [];
        }
        if (str_contains($identity, 'mysql')) {
            return ['--set-gtid-purged=OFF'];
        }

        throw new RuntimeException('The backup tool is not a supported MySQL or MariaDB dump executable.');
    }

    private function destination(): string
    {
        $configured = (string) config('educatrak.backup.destination');
        $destination = $configured === '' ? false : realpath($configured);
        if ($destination === false || ! is_dir($destination)) {
            throw new RuntimeException('The backup destination is not configured, does not exist, or is not writable.');
        }
        $applicationRoot = realpath(base_path());
        if ($applicationRoot !== false && str_starts_with(strtolower($destination.DIRECTORY_SEPARATOR), strtolower($applicationRoot.DIRECTORY_SEPARATOR))) {
            throw new RuntimeException('The backup destination must be outside the application folder.');
        }
        if (! is_writable($destination)) {
            throw new RuntimeException('The backup destination is not configured, does not exist, or is not writable.');
        }

        return $destination;
    }

    /** @return array<string, mixed> */
    private function connection(): array
    {
        $connection = config('database.connections.'.config('educatrak.backup.connection'));
        if (! is_array($connection) || ! in_array($connection['driver'] ?? null, ['mysql', 'mariadb'], true) || blank($connection['database'] ?? null)) {
            throw new RuntimeException('Backups require a configured MySQL or MariaDB database connection.');
        }

        return $connection;
    }

    /**
     * Credentials go in a short-lived option file instead of process arguments, so they never
     * appear in process listings.
     *
     * @param  array<string, mixed>  $connection
     */
    private function writeCredentialsFile(array $connection): string
    {
        $path = tempnam(sys_get_temp_dir(), 'edtk');
        if ($path === false) {
            throw new RuntimeException('A temporary credentials file could not be created.');
        }
        @chmod($path, 0600);
        $quote = fn (mixed $value): string => '"'.addcslashes((string) $value, '"\\').'"';
        file_put_contents($path, implode("\n", [
            '[client]',
            'user='.$quote($connection['username'] ?? ''),
            'password='.$quote($connection['password'] ?? ''),
            'host='.$quote($connection['host'] ?? '127.0.0.1'),
            'port='.$quote($connection['port'] ?? 3306),
            '',
        ]));

        return $path;
    }

    private function dumpCompleted(string $path): bool
    {
        $handle = fopen($path, 'rb');
        if ($handle === false) {
            return false;
        }
        fseek($handle, -512, SEEK_END);
        $tail = (string) stream_get_contents($handle);
        fclose($handle);

        return str_contains($tail, '-- Dump completed');
    }

    /**
     * Recovery-copy rotation: keep the 30 newest daily files plus the newest file of each of the
     * 12 most recent months. Only files this service created are considered. Disabled unless
     * BACKUP_ROTATION_ENABLED is true.
     */
    private function rotate(string $destination): void
    {
        if (! config('educatrak.backup.rotation_enabled')) {
            return;
        }
        $files = collect(scandir($destination) ?: [])
            ->filter(fn (string $file): bool => preg_match('/^educatrak-\d{8}-\d{6}-[a-z0-9]{8}\.sql$/', $file) === 1)
            ->sortDesc()
            ->values();
        $keep = $files->take((int) config('educatrak.backup.keep_daily'))
            ->merge($files->groupBy(fn (string $file): string => substr($file, 10, 6))->map->first()->take((int) config('educatrak.backup.keep_monthly')))
            ->unique();
        $files->diff($keep)->each(fn (string $file) => @unlink($destination.DIRECTORY_SEPARATOR.$file));
    }

    private function record(string $trigger, ?User $requestedBy, mixed $startedAt, string $result, ?string $error, ?int $size = null, ?string $fileName = null, ?string $checksum = null): BackupRecord
    {
        $record = BackupRecord::query()->forceCreate([
            'trigger' => $trigger,
            'requested_by' => $requestedBy?->id,
            'started_at' => $startedAt,
            'result' => $result,
            'size_bytes' => $size,
            'file_name' => $fileName,
            'checksum_sha256' => $checksum,
            'error' => $error === null ? null : Str::limit($error, 250),
            'completed_at' => now(),
        ]);
        AuditEntry::query()->forceCreate([
            'user_id' => $requestedBy?->id,
            'action' => "backup.{$result}",
            'entity_type' => $record->getMorphClass(),
            'entity_id' => (string) $record->id,
            'after' => ['trigger' => $trigger, 'size_bytes' => $size, 'checksum_sha256' => $checksum, 'error' => $record->error],
            'occurred_at' => now(),
        ]);

        return $record;
    }
}
