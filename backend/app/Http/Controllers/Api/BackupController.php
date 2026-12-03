<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BackupRecord;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\BackupSettings;
use App\Services\DatabaseBackupService;
use App\Support\CapabilityMap;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

class BackupController extends Controller
{
    public function index(Request $request, DatabaseBackupService $backups): JsonResponse
    {
        $data = $backups->overview($request->boolean('summary'));
        if (! CapabilityMap::allows($request->user()->role, 'backup.manage')) {
            $data['locations'] = collect($data['locations'])->map(function (array $location): array {
                unset($location['path']);

                return $location;
            });
        }

        return response()->json(['data' => $data]);
    }

    public function run(Request $request, DatabaseBackupService $backups, AuditLogger $audit): JsonResponse
    {
        /** @var User $user */ $user = $request->user();
        $audit->record($request, 'backup.requested', null, null, ['trigger' => 'manual']);
        $record = $backups->run('manual', $user);
        if ($record === null) {
            return response()->json(['message' => 'A backup is already running. Try again after it finishes.'], 409);
        }

        return response()->json(['data' => $record], $record['result'] === 'succeeded' ? 201 : 500);
    }

    public function verify(BackupRecord $backupRecord, Request $request, DatabaseBackupService $backups): JsonResponse
    {
        /** @var User $user */ $user = $request->user();

        return response()->json(['data' => $backups->verify($backupRecord, $user)]);
    }

    public function locations(Request $request, DatabaseBackupService $backups): JsonResponse
    {
        $rows = $backups->locations()->map(function (array $location) use ($request): array {
            if (! CapabilityMap::allows($request->user()->role, 'backup.manage')) {
                unset($location['path']);
            }

            return $location;
        });

        return response()->json(['data' => $rows]);
    }

    public function folders(Request $request, DatabaseBackupService $backups): JsonResponse
    {
        $validated = $request->validate(['path' => ['nullable', 'string', 'max:1024']]);
        try {
            return response()->json(['data' => $backups->folders($validated['path'] ?? null)]);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    public function addLocation(Request $request, DatabaseBackupService $backups): JsonResponse
    {
        $fields = $request->validate(['label' => ['required', 'string', 'max:80'], 'path' => ['required', 'string', 'max:1024']]);
        try {
            return response()->json(['data' => $backups->addLocation($fields['label'], $fields['path'], $request->user())], 201);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    public function setLocationEnabled(int $location, Request $request, DatabaseBackupService $backups): JsonResponse
    {
        $fields = $request->validate(['enabled' => ['required', 'boolean']]);
        try {
            return response()->json(['data' => $backups->setLocationEnabled($location, (bool) $fields['enabled'], $request->user())]);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    public function settings(Request $request, BackupSettings $settings): JsonResponse
    {
        return response()->json(['data' => $settings->get()]);
    }

    public function updateSettings(Request $request, BackupSettings $settings, AuditLogger $audit): JsonResponse
    {
        $fields = $request->validate(['time' => ['required', 'date_format:H:i'], 'signOutBackup' => ['required', 'boolean']]);
        $before = $settings->get();
        $next = ['time' => $fields['time'], 'signOutBackup' => (bool) $fields['signOutBackup']];
        if ($before !== $next) {
            $settings->save($next, (int) $request->user()->id);
            $audit->record($request, 'backup.settings_updated', null, $before, $next);
        }

        return response()->json(['data' => $settings->get()]);
    }
}
