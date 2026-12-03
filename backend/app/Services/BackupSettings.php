<?php

namespace App\Services;

use App\Models\SystemSetting;
use Illuminate\Support\Facades\DB;

class BackupSettings
{
    public function time(): string
    {
        return (string) (SystemSetting::query()->where('key', 'backup.daily_at')->first()?->value ?? '16:00');
    }

    public function signOutEnabled(): bool
    {
        $value = SystemSetting::query()->where('key', 'backup.sign_out_enabled')->first()?->value;

        return $value === null ? true : filter_var($value, FILTER_VALIDATE_BOOLEAN);
    }

    /** @return array{time:string,signOutBackup:bool} */
    public function get(): array
    {
        return ['time' => $this->time(), 'signOutBackup' => $this->signOutEnabled()];
    }

    /** @param array{time:string,signOutBackup:bool} $values */
    public function save(array $values, int $userId): void
    {
        DB::transaction(function () use ($values, $userId): void {
            foreach (['backup.daily_at' => $values['time'], 'backup.sign_out_enabled' => $values['signOutBackup']] as $key => $value) {
                SystemSetting::query()->updateOrCreate(['key' => $key], ['value' => $value, 'updated_by' => $userId]);
            }
        });
    }
}
