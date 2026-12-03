<?php

namespace Tests\Unit;

use App\Services\BackupRetention;
use Carbon\CarbonImmutable;
use PHPUnit\Framework\TestCase;

class BackupRetentionTest extends TestCase
{
    public function test_retention_keeps_recent_archives_and_ignores_files_outside_educatrak_pattern(): void
    {
        $now = CarbonImmutable::parse('2026-12-03 16:00:00', 'Asia/Manila');
        $recent = 'educatrak-2026-12-03_at_15-55.zip';
        $yesterday = 'educatrak-2026-12-02_at_16-00.zip';
        $old = 'educatrak-2020-01-01_at_16-00.zip';
        $unrelated = 'backup-2020-01-01.zip';
        $cliniq = 'cliniq-2020-01-01_at_16-00.zip';

        $expired = BackupRetention::expired([$recent, $yesterday, $old, $unrelated, $cliniq], $now);

        self::assertNotContains($recent, $expired);
        self::assertNotContains($yesterday, $expired);
        self::assertContains($old, $expired);
        self::assertNotContains($unrelated, $expired);
        self::assertNotContains($cliniq, $expired);
    }
}
