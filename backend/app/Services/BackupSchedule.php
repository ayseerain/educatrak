<?php

namespace App\Services;

use App\Models\BackupRecord;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;

class BackupSchedule
{
    private const HEARTBEAT_KEY = 'educatrak.backup.scheduler.last_tick';

    private const TIMEZONE = 'Asia/Manila';

    public function __construct(private readonly BackupSettings $settings) {}

    public function tick(): void
    {
        Cache::forever(self::HEARTBEAT_KEY, CarbonImmutable::now(self::TIMEZONE)->toIso8601String());
    }

    public function isDue(): bool
    {
        $now = CarbonImmutable::now(self::TIMEZONE);
        $slot = $this->latestElapsedSlot($now);

        return ! BackupRecord::query()->where('started_at', '>=', $slot->setTimezone(config('app.timezone'))->toDateTimeString())->exists();
    }

    /** @return array{nextAt:string,missed:bool,schedulerRunning:bool,schedulerLastSeenAt:?string} */
    public function summary(): array
    {
        $now = CarbonImmutable::now(self::TIMEZONE);
        $todaySlot = $now->startOfDay()->setTimeFromTimeString($this->settings->time());
        $lastSeenValue = Cache::get(self::HEARTBEAT_KEY);
        $lastSeen = is_string($lastSeenValue) ? CarbonImmutable::parse($lastSeenValue)->setTimezone(self::TIMEZONE) : null;
        $isDue = $this->isDue();
        $next = $isDue ? $this->latestElapsedSlot($now) : ($now->lt($todaySlot) ? $todaySlot : $todaySlot->addDay());

        return [
            'nextAt' => $next->toIso8601String(),
            'missed' => $isDue,
            'schedulerRunning' => $lastSeen !== null && $lastSeen->greaterThanOrEqualTo($now->subMinutes(3)),
            'schedulerLastSeenAt' => $lastSeen?->toIso8601String(),
        ];
    }

    private function latestElapsedSlot(CarbonImmutable $now): CarbonImmutable
    {
        $todaySlot = $now->startOfDay()->setTimeFromTimeString($this->settings->time());

        return $now->lt($todaySlot) ? $todaySlot->subDay() : $todaySlot;
    }
}
