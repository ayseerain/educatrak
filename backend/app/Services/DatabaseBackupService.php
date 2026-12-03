<?php

namespace App\Services;

use App\Models\AuditEntry;
use App\Models\BackupRecord;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;
use ZipArchive;

class DatabaseBackupService
{
    public const LockName = 'educatrak-database-backup';

    private const LOCK_SECONDS = 3600;

    private ?array $localDriveRoots = null;

    public function __construct(private readonly BackupSettings $settings) {}

    /** @return array<string,mixed> */
    public function overview(bool $summary = false): array
    {
        $query = BackupRecord::query()->with(['requester:id,full_name,username', 'verifier:id,full_name,username'])
            ->orderByDesc('completed_at')->orderByDesc('id');
        $records = $query->limit($summary ? 1 : 100)->get();
        $ids = $records->pluck('id');
        $destinations = DB::table('backup_location_results as r')->join('backup_locations as l', 'l.id', '=', 'r.backup_location_id')
            ->whereIn('r.backup_record_id', $ids)->get(['r.backup_record_id', 'l.id as location_id', 'l.label', 'r.result', 'r.error', 'r.file_name', 'r.relative_path', 'r.size_bytes', 'r.checksum_sha256'])
            ->groupBy('backup_record_id');
        $latest = $records->first();
        $latestSuccess = BackupRecord::query()->where('result', 'succeeded')->orderByDesc('completed_at')->first();
        $locations = $this->locations();
        $schedule = app(BackupSchedule::class)->summary();

        return [
            'latest' => $latest ? $this->recordData($latest, $destinations->get($latest->id, collect())) : null,
            'latestSuccessfulAt' => $latestSuccess?->completed_at?->toISOString(),
            'needsVerification' => $latest !== null && $latest->result === 'succeeded' && $latest->verified_at === null,
            'recentFailure' => $records->firstWhere('result', 'failed') ? $this->recordData($records->firstWhere('result', 'failed'), $destinations->get($records->firstWhere('result', 'failed')->id, collect())) : null,
            'records' => $records->map(fn (BackupRecord $r) => $this->recordData($r, $destinations->get($r->id, collect())))->values(),
            'locations' => $locations,
            'schedule' => $schedule,
            'stale' => $latestSuccess === null || $latestSuccess->completed_at->lt(now()->subHours(48)),
            'manualBackupAvailable' => class_exists(ZipArchive::class) && $locations->contains(fn ($l) => $l['enabled'] && $l['available']),
            'unavailableReason' => ! class_exists(ZipArchive::class) ? "Backups need PHP's zip extension enabled." : ($locations->where('enabled', true)->where('available', true)->isEmpty() ? 'Add and enable a writable backup location.' : null),
        ];
    }

    /** @return Collection<int,array<string,mixed>> */
    public function locations(): Collection
    {
        $rows = DB::table('backup_locations')->orderBy('id')->get();
        $last = DB::table('backup_location_results')->where('result', 'succeeded')->select('backup_location_id', DB::raw('MAX(created_at) as last_success_at'))->groupBy('backup_location_id')->pluck('last_success_at', 'backup_location_id');

        return $rows->map(function ($l) use ($last): array {
            $exists = is_dir($l->path);
            $writable = $exists && is_writable($l->path);
            $lastAt = $last->get($l->id);

            return ['id' => (string) $l->id, 'label' => $l->label, 'path' => $l->path, 'enabled' => (bool) $l->enabled, 'available' => $writable,
                'availability' => ! $exists ? 'unavailable' : (! $writable ? 'not_writable' : 'available'),
                'lastSuccessAt' => $lastAt ? CarbonImmutable::parse($lastAt)->toIso8601String() : null,
                'lagging' => (bool) $l->enabled && (! $lastAt || CarbonImmutable::parse($lastAt)->lt(now()->subHours(48)))];
        });
    }

    /** @return array{drives:list<array{root:string,name:string,kind:string,freeBytes:?int}>,folders:list<string>,current:?string} */
    public function folders(?string $path): array
    {
        $drives = [];
        foreach (range('A', 'Z') as $letter) {
            $root = $letter.':\\';
            if (isset($this->localDriveRoots()[$letter]) && @is_dir($root)) {
                $free = @disk_free_space($root);
                $drives[] = ['root' => $root, 'name' => $letter.':', 'kind' => $letter === 'C' ? 'internal' : 'other', 'freeBytes' => $free === false ? null : (int) $free];
            }
        }
        if ($path === null || trim($path) === '') {
            return ['drives' => $drives, 'folders' => [], 'current' => null];
        }
        $canonical = $this->canonicalLocalDirectory($path, false);
        $folders = [];
        $entries = @scandir($canonical);
        if ($entries === false) {
            throw new RuntimeException('EducatraK cannot read this folder. Choose an accessible local folder.');
        }
        foreach ($entries as $entry) {
            if ($entry === '.' || $entry === '..' || $entry[0] === '$' || in_array(strtolower($entry), ['system volume information', '$recycle.bin'], true)) {
                continue;
            }
            $child = $canonical.DIRECTORY_SEPARATOR.$entry;
            if (is_dir($child) && ! is_link($child)) {
                $folders[] = $entry;
            }
        }
        natcasesort($folders);

        return ['drives' => $drives, 'folders' => array_values($folders), 'current' => $canonical];
    }

    /** @return array<string,mixed> */
    public function addLocation(string $label, string $path, User $actor): array
    {
        $label = trim($label);
        if ($label === '' || mb_strlen($label) > 80) {
            throw new RuntimeException('Enter a location label of 1 to 80 characters.');
        }
        $canonical = $this->canonicalLocalDirectory($path, true);
        $hash = hash('sha256', mb_strtolower(rtrim(str_replace('/', '\\', $canonical), '\\')));
        if (DB::table('backup_locations')->where('normalized_path_hash', $hash)->exists()) {
            throw new RuntimeException('This folder is already configured. Enable it in the locations list.');
        }
        if (! is_writable($canonical)) {
            throw new RuntimeException('EducatraK cannot write to this folder. Choose another local folder.');
        }
        try {
            $id = DB::transaction(function () use ($label, $canonical, $hash, $actor): int {
                $id = DB::table('backup_locations')->insertGetId(['label' => $label, 'path' => $canonical, 'normalized_path_hash' => $hash, 'enabled' => true, 'created_by' => $actor->id, 'created_at' => now(), 'updated_at' => now()]);
                $this->audit('backup.location_added', $actor, ['location_id' => (string) $id, 'label' => $label]);

                return $id;
            });
        } catch (QueryException $exception) {
            if (DB::table('backup_locations')->where('normalized_path_hash', $hash)->exists()) {
                throw new RuntimeException('This folder is already configured. Enable it in the locations list.', previous: $exception);
            }
            throw $exception;
        }

        return $this->locations()->firstWhere('id', (string) $id);
    }

    /** @return array<string,mixed> */
    public function setLocationEnabled(int $id, bool $enabled, User $actor): array
    {
        $location = DB::table('backup_locations')->where('id', $id)->first();
        abort_if(! $location, 404);
        DB::transaction(function () use ($id, $enabled, $actor): void {
            DB::table('backup_locations')->lockForUpdate()->get(['id']);
            $current = DB::table('backup_locations')->where('id', $id)->first();
            abort_if(! $current, 404);
            if (! $enabled && $current->enabled && DB::table('backup_locations')->where('enabled', true)->count() <= 1) {
                throw new RuntimeException('Enable another backup location before disabling the final enabled location.');
            }
            if ((bool) $current->enabled !== $enabled) {
                DB::table('backup_locations')->where('id', $id)->update(['enabled' => $enabled, 'updated_at' => now()]);
                $this->audit($enabled ? 'backup.location_enabled' : 'backup.location_disabled', $actor, ['location_id' => (string) $id, 'label' => $current->label]);
            }
        });

        return $this->locations()->firstWhere('id', (string) $id);
    }

    /** @return array<string,mixed>|null */
    public function run(string $trigger, ?User $actor = null): ?array
    {
        $lock = Cache::lock(self::LockName, self::LOCK_SECONDS);
        if (! $lock->get()) {
            return null;
        }
        $work = storage_path('app/backup-work/'.Str::random(20));
        $run = null;
        try {
            $targets = DB::table('backup_locations')->where('enabled', true)->orderBy('id')->get();
            $run = BackupRecord::query()->create(['trigger' => $trigger, 'requested_by' => $actor?->id, 'result' => 'running', 'started_at' => now(), 'completed_at' => null, 'size_bytes' => null, 'error' => null]);
            $this->audit('backup.started', $actor, ['backup_id' => (string) $run->id, 'trigger' => $trigger]);
            if ($targets->isEmpty()) {
                throw new RuntimeException('No enabled backup locations are configured.');
            }
            if (! class_exists(ZipArchive::class)) {
                throw new RuntimeException("Backups need PHP's zip extension enabled.");
            }
            if (! mkdir($work, 0700, true) && ! is_dir($work)) {
                throw new RuntimeException('A protected temporary backup directory could not be created.');
            }
            $now = CarbonImmutable::now('Asia/Manila');
            $dump = $this->dump($work);
            $zipPath = $this->archive($work, $dump, $now);
            $zipSize = filesize($zipPath);
            $zipHash = hash_file('sha256', $zipPath);
            if ($zipSize === false || $zipSize < 1 || $zipHash === false) {
                throw new RuntimeException('The backup archive failed integrity checks.');
            }
            $this->validateArchive($zipPath);
            $fileName = $this->availableFileName($targets, $now);
            $overall = false;
            foreach ($targets as $target) {
                $result = $this->copyToLocation($target->path, $zipPath, $fileName, $now, $zipSize, $zipHash);
                DB::table('backup_location_results')->insert(['backup_record_id' => $run->id, 'backup_location_id' => $target->id, 'result' => $result['ok'] ? 'succeeded' : 'failed', 'file_name' => $result['file'], 'relative_path' => $result['relative'], 'size_bytes' => $result['ok'] ? $zipSize : null, 'checksum_sha256' => $result['ok'] ? $zipHash : null, 'error' => $result['error'], 'created_at' => now(), 'updated_at' => now()]);
                $overall = $overall || $result['ok'];
            }
            $result = $overall ? 'succeeded' : 'failed';
            $error = $overall ? null : 'No enabled location received a complete backup archive.';
            $run->forceFill(['result' => $result, 'size_bytes' => $overall ? $zipSize : null, 'file_name' => $fileName, 'checksum_sha256' => $overall ? $zipHash : null, 'error' => $error, 'completed_at' => now()])->save();
            $this->audit('backup.'.$result, $actor, ['backup_id' => (string) $run->id, 'trigger' => $trigger, 'size_bytes' => $overall ? $zipSize : null, 'checksum_sha256' => $overall ? $zipHash : null, 'destination_count' => $targets->count()]);

            return ['id' => (string) $run->id, 'result' => $result, 'trigger' => $trigger, 'sizeBytes' => $overall ? $zipSize : null, 'checksumSha256' => $overall ? $zipHash : null, 'error' => $error];
        } catch (Throwable $e) {
            $message = Str::limit($this->safeError($e), 250, '');
            if ($run) {
                $run->forceFill(['result' => 'failed', 'error' => $message, 'completed_at' => now()])->save();
                foreach (DB::table('backup_locations')->where('enabled', true)->whereNotIn('id', DB::table('backup_location_results')->where('backup_record_id', $run->id)->select('backup_location_id'))->get() as $target) {
                    DB::table('backup_location_results')->insert(['backup_record_id' => $run->id, 'backup_location_id' => $target->id, 'result' => 'failed', 'error' => $message, 'created_at' => now(), 'updated_at' => now()]);
                }
                $this->audit('backup.failed', $actor, ['backup_id' => (string) $run->id, 'trigger' => $trigger, 'error' => $message]);

                return ['id' => (string) $run->id, 'result' => 'failed', 'trigger' => $trigger, 'sizeBytes' => null, 'checksumSha256' => null, 'error' => $message];
            }
            throw $e;
        } finally {
            $this->removeTree($work);
            $lock->release();
        }
    }

    /** @return array<string,mixed> */
    public function verify(BackupRecord $record, User $actor): array
    {
        abort_if($record->result !== 'succeeded', 422, 'Only a successful backup can be verified.');
        DB::transaction(function () use ($record, $actor): void {
            $record->forceFill(['verified_by' => $actor->id, 'verified_at' => now()])->save();
            $this->audit('backup.verified', $actor, ['backup_id' => (string) $record->id]);
        });

        return ['id' => (string) $record->id, 'verifiedAt' => $record->verified_at?->toIso8601String(), 'verifiedBy' => $actor->full_name];
    }

    private function dump(string $work): string
    {
        $connection = (string) config('educatrak.backup.connection');
        $c = config('database.connections.'.$connection);
        if (! is_array($c) || ($c['driver'] ?? null) !== 'mysql' || blank($c['database'] ?? null)) {
            throw new RuntimeException('Backups require the configured MySQL application database.');
        }
        $tool = (string) config('educatrak.backup.mysqldump_path');
        if ((str_contains($tool, DIRECTORY_SEPARATOR) || str_contains($tool, '/')) && ! is_file($tool)) {
            throw new RuntimeException('The configured MySQL 8.4 dump utility could not be found.');
        }
        $version = Process::timeout(10)->run([$tool, '--version']);
        if ($version->failed() || ! str_contains(strtolower($version->output().' '.$version->errorOutput()), 'mysql') || ! str_contains($version->output().' '.$version->errorOutput(), '8.4')) {
            throw new RuntimeException('The configured dump utility must be compatible with MySQL 8.4.');
        }
        $options = $work.DIRECTORY_SEPARATOR.'client.cnf';
        $dump = $work.DIRECTORY_SEPARATOR.'educatrak.sql';
        $quote = fn ($v) => '"'.addcslashes((string) $v, '"\\').'"';
        file_put_contents($options, "[client]\nuser=".$quote($c['username'] ?? '')."\npassword=".$quote($c['password'] ?? '')."\nhost=".$quote($c['host'] ?? '127.0.0.1')."\nport=".(int) ($c['port'] ?? 3306)."\n");
        @chmod($options, 0600);
        try {
            $p = Process::timeout((int) config('educatrak.backup.timeout_seconds', 900))->env(PHP_OS_FAMILY === 'Windows' ? ['SystemRoot' => getenv('SystemRoot') ?: 'C:\\Windows'] : [])->run([$tool, '--defaults-extra-file='.$options, '--single-transaction', '--routines', '--triggers', '--hex-blob', '--no-tablespaces', '--set-gtid-purged=OFF', '--result-file='.$dump, (string) $c['database']]);
            if ($p->failed()) {
                throw new RuntimeException('The database dump utility exited with code '.($p->exitCode() ?? 'unknown').'.');
            }
        } finally {
            @unlink($options);
        }
        if (! is_file($dump) || filesize($dump) < 1) {
            throw new RuntimeException('The database dump is empty or incomplete.');
        }
        $tail = file_get_contents($dump, false, null, max(0, filesize($dump) - 1024));
        if ($tail === false || ! str_contains($tail, 'Dump completed')) {
            throw new RuntimeException('The database dump is empty or incomplete.');
        }

        return $dump;
    }

    private function archive(string $work, string $dump, CarbonImmutable $at): string
    {
        $path = $work.DIRECTORY_SEPARATOR.'educatrak.zip';
        $zip = new ZipArchive;
        if ($zip->open($path, ZipArchive::CREATE | ZipArchive::EXCL) !== true) {
            throw new RuntimeException('The backup archive could not be created.');
        }
        $zip->addFile($dump, 'educatrak.sql');
        $zip->addFromString('manifest.json', (string) json_encode(['app' => 'EducatraK', 'version' => (string) config('app.version', '1'), 'createdAt' => $at->toIso8601String(), 'timezone' => 'Asia/Manila', 'database' => ['file' => 'educatrak.sql', 'sha256' => hash_file('sha256', $dump)]], JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR));
        if (! $zip->close()) {
            throw new RuntimeException('The backup archive could not be finalized.');
        }

        return $path;
    }

    private function validateArchive(string $path): void
    {
        $zip = new ZipArchive;
        if ($zip->open($path, ZipArchive::RDONLY | ZipArchive::CHECKCONS) !== true) {
            throw new RuntimeException('The backup archive failed integrity checks.');
        }
        $valid = $zip->locateName('educatrak.sql') !== false && $zip->locateName('manifest.json') !== false && $zip->numFiles === 2;
        $zip->close();
        if (! $valid) {
            throw new RuntimeException('The backup archive contents are incomplete.');
        }
    }

    private function availableFileName($targets, CarbonImmutable $at): string
    {
        $base = 'educatrak-'.$at->format('Y-m-d_\\a\\t_H-i');
        $n = 1;
        do {
            $candidate = $base.($n === 1 ? '' : '-'.$n).'.zip';
            $exists = false;
            foreach ($targets as $t) {
                $folder = rtrim($t->path, '\\/').DIRECTORY_SEPARATOR.'.educatrak'.DIRECTORY_SEPARATOR.'backups'.DIRECTORY_SEPARATOR.$at->format('Y').DIRECTORY_SEPARATOR.$at->format('m');
                if (file_exists($folder.DIRECTORY_SEPARATOR.$candidate)) {
                    $exists = true;
                    break;
                }
            } $n++;
        } while ($exists && $n < 10000);
        if ($exists) {
            throw new RuntimeException('A unique backup archive filename could not be allocated.');
        }

        return $candidate;
    }

    /** @return array{ok:bool,file:?string,relative:?string,error:?string} */
    private function copyToLocation(string $location, string $archive, string $name, CarbonImmutable $at, int $size, string $checksum): array
    {
        $partial = null;
        try {
            $location = $this->canonicalLocalDirectory($location, true);
            if (! is_writable($location)) {
                throw new RuntimeException('The destination is not writable.');
            }
            $root = $location.DIRECTORY_SEPARATOR.'.educatrak';
            $folder = $root.DIRECTORY_SEPARATOR.'backups'.DIRECTORY_SEPARATOR.$at->format('Y').DIRECTORY_SEPARATOR.$at->format('m');
            $logs = $root.DIRECTORY_SEPARATOR.'logs';
            foreach ([$root, $folder, $logs] as $dir) {
                if (! is_dir($dir) && ! mkdir($dir, 0700, true) && ! is_dir($dir)) {
                    throw new RuntimeException('Required backup folders could not be created.');
                } @chmod($dir, 0700);
            }
            $marker = $root.DIRECTORY_SEPARATOR.'educatrak.json';
            if (! is_file($marker)) {
                $tmp = $marker.'.'.Str::random(8).'.partial';
                file_put_contents($tmp, (string) json_encode(['app' => 'EducatraK', 'structureVersion' => 1, 'createdOn' => $at->toDateString()], JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR), LOCK_EX);
                @chmod($tmp, 0600);
                if (! @rename($tmp, $marker)) {
                    @unlink($tmp);
                    throw new RuntimeException('The EducatraK backup marker could not be written.');
                }
            }
            $target = $folder.DIRECTORY_SEPARATOR.$name;
            if (file_exists($target)) {
                throw new RuntimeException('A backup archive with this filename already exists.');
            }
            $partial = $target.'.'.Str::random(10).'.partial';
            $in = fopen($archive, 'rb');
            $out = fopen($partial, 'xb');
            if (! $in || ! $out) {
                throw new RuntimeException('A temporary archive could not be created at this location.');
            }
            try {
                if (stream_copy_to_stream($in, $out) !== $size) {
                    throw new RuntimeException('The backup archive copy was incomplete.');
                }
            } finally {
                fclose($in);
                fclose($out);
            }
            @chmod($partial, 0600);
            if (hash_file('sha256', $partial) !== $checksum) {
                throw new RuntimeException('The copied archive checksum did not match.');
            }
            if (! @rename($partial, $target)) {
                throw new RuntimeException('The completed backup archive could not be finalized.');
            } $partial = null;
            $relative = substr($target, strlen($location) + 1);
            @file_put_contents($logs.DIRECTORY_SEPARATOR.'backup-'.$at->format('Y-m').'.log', $at->toIso8601String()." succeeded {$name} {$size} {$checksum}\n", FILE_APPEND | LOCK_EX);
            $this->prune($root.DIRECTORY_SEPARATOR.'backups', $at);

            return ['ok' => true, 'file' => $name, 'relative' => $relative, 'error' => null];
        } catch (Throwable $e) {
            if ($partial && is_file($partial)) {
                @unlink($partial);
            }

            return ['ok' => false, 'file' => $name, 'relative' => null, 'error' => Str::limit($this->safeError($e), 250, '')];
        }
    }

    private function prune(string $root, CarbonImmutable $now): void
    {
        $files = [];
        foreach (glob($root.DIRECTORY_SEPARATOR.'*'.DIRECTORY_SEPARATOR.'*'.DIRECTORY_SEPARATOR.'educatrak-*.zip') ?: [] as $file) {
            $files[] = $file;
        }
        foreach (BackupRetention::expired($files, $now) as $file) {
            @unlink($file);
        }
    }

    private function canonicalLocalDirectory(string $path, bool $writable): string
    {
        $path = trim($path);
        if ($path === '' || str_starts_with($path, '\\\\') || str_starts_with($path, '//')) {
            throw new RuntimeException('Choose a local drive or folder; network paths are not supported.');
        }
        $real = realpath($path);
        if ($real === false || ! is_dir($real) || is_link($path)) {
            throw new RuntimeException('The selected folder is unavailable or invalid.');
        }
        if (PHP_OS_FAMILY === 'Windows') {
            if (preg_match('/^([A-Za-z]):\\\\/', $real, $matches) !== 1) {
                throw new RuntimeException('Choose a local Windows drive path.');
            }
            if (! isset($this->localDriveRoots()[strtoupper($matches[1])])) {
                throw new RuntimeException('Network and non-local drives are not supported as backup locations.');
            }
            if (preg_match('/^[A-Za-z]:\\\\?$/', $real) === 1) {
                return strtoupper($real[0]).':\\';
            }
        }
        $app = realpath(base_path());
        if ($app !== false && str_starts_with(strtolower(rtrim($real, '\\/').DIRECTORY_SEPARATOR), strtolower(rtrim($app, '\\/').DIRECTORY_SEPARATOR))) {
            throw new RuntimeException('Backup locations must be outside the EducatraK application folder.');
        }

        return rtrim($real, '\\/');
    }

    /** @return array<string,true> drive letter to local fixed/removable/RAM disk; network drives are excluded */
    private function localDriveRoots(): array
    {
        if ($this->localDriveRoots !== null) {
            return $this->localDriveRoots;
        }
        if (PHP_OS_FAMILY !== 'Windows') {
            return $this->localDriveRoots = [];
        }
        $systemRoot = getenv('SystemRoot') ?: 'C:\\Windows';
        $fsutil = rtrim($systemRoot, '\\/').DIRECTORY_SEPARATOR.'System32'.DIRECTORY_SEPARATOR.'fsutil.exe';
        if (! is_file($fsutil)) {
            throw new RuntimeException('EducatraK could not confirm which host drives are local.');
        }
        $roots = [];
        foreach (range('A', 'Z') as $letter) {
            $root = $letter.':\\';
            if (! @is_dir($root)) {
                continue;
            }
            $result = Process::timeout(5)->run([$fsutil, 'fsinfo', 'drivetype', $root]);
            if ($result->failed()) {
                throw new RuntimeException('EducatraK could not confirm which host drives are local.');
            }
            $type = strtolower($result->output());
            if (str_contains($type, 'fixed drive') || str_contains($type, 'removable drive') || str_contains($type, 'ram disk')) {
                $roots[$letter] = true;
            }
        }

        return $this->localDriveRoots = $roots;
    }

    private function recordData(BackupRecord $r, $destinations): array
    {
        return ['id' => (string) $r->id, 'trigger' => $r->trigger, 'requestedBy' => $r->requester?->full_name ?? $r->requester?->username, 'result' => $r->result, 'sizeBytes' => $r->size_bytes, 'checksumSha256' => $r->checksum_sha256, 'error' => $r->error, 'startedAt' => $r->started_at?->toIso8601String(), 'completedAt' => $r->completed_at?->toIso8601String(), 'verifiedAt' => $r->verified_at?->toIso8601String(), 'verifiedBy' => $r->verifier?->full_name ?? $r->verifier?->username, 'destinations' => $destinations->map(fn ($d) => ['id' => (string) $d->location_id, 'label' => $d->label, 'result' => $d->result, 'error' => $d->error, 'fileName' => $d->file_name, 'path' => $d->relative_path, 'sizeBytes' => $d->size_bytes, 'checksumSha256' => $d->checksum_sha256])->values()];
    }

    private function audit(string $action, ?User $actor, ?array $after): void
    {
        AuditEntry::query()->forceCreate(['user_id' => $actor?->id, 'action' => $action, 'entity_type' => 'backup', 'entity_id' => 'system', 'before' => null, 'after' => $after, 'ip_address' => null, 'user_agent' => null, 'occurred_at' => now()]);
    }

    private function safeError(Throwable $e): string
    {
        $message = $e->getMessage();
        foreach ([(string) config('database.connections.'.config('educatrak.backup.connection').'.password'), (string) config('database.connections.'.config('educatrak.backup.connection').'.username')] as $secret) {
            if ($secret !== '') {
                $message = str_replace($secret, '[redacted]', $message);
            }
        }

        return $message === '' ? 'The backup could not be completed.' : $message;
    }

    private function removeTree(string $path): void
    {
        if (! is_dir($path)) {
            return;
        } foreach (scandir($path) ?: [] as $entry) {
            if ($entry === '.' || $entry === '..') {
                continue;
            }$child = $path.DIRECTORY_SEPARATOR.$entry;
            if (is_dir($child) && ! is_link($child)) {
                $this->removeTree($child);
            } else {
                @unlink($child);
            }
        } @rmdir($path);
    }
}
