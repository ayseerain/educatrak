<?php

namespace App\Services;

use Carbon\CarbonImmutable;

class BackupRetention
{
    /** @param list<string> $files @return list<string> */
    public static function expired(array $files, CarbonImmutable $now): array
    {
        $dated = [];
        foreach ($files as $path) {
            $name = basename($path);
            if (preg_match('/^educatrak-(\d{4}-\d{2}-\d{2})_at_(\d{2})-(\d{2})(?:-(\d+))?\.zip$/', $name, $m) !== 1) {
                continue;
            }
            try {
                $dated[$path] = CarbonImmutable::parse("{$m[1]} {$m[2]}:{$m[3]}", $now->getTimezone());
            } catch (\Throwable) {
            }
        }
        uasort($dated, fn (CarbonImmutable $a, CarbonImmutable $b): int => $b <=> $a);
        $today = $now->startOfDay();
        $weekFrom = $today->startOfWeek()->subWeeks(11);
        $monthFrom = $today->startOfMonth()->subMonths(11);
        $seen = [];
        $keep = [];
        foreach ($dated as $path => $at) {
            $days = (int) $at->startOfDay()->diffInDays($today, true);
            foreach ([['recent', $path, $days < 2], ['day', $at->format('Y-m-d'), $days < 30], ['week', $at->format('o-W'), $at >= $weekFrom], ['month', $at->format('Y-m'), $at >= $monthFrom]] as [$kind, $key, $inRange]) {
                if ($inRange && ! isset($seen[$kind][$key])) {
                    $seen[$kind][$key] = true;
                    $keep[$path] = true;
                }
            }
        }

        return array_values(array_diff(array_keys($dated), array_keys($keep)));
    }
}
