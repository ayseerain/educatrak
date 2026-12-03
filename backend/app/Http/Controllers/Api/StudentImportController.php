<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\StudentImportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class StudentImportController extends Controller
{
    private const ROW_RULES = [
        'rows' => ['required', 'array', 'min:1', 'max:5000'],
        'rows.*' => ['required', 'array:source_row,lrn,full_name,grade_level,section'],
        'rows.*.source_row' => ['required', 'integer', 'min:2'],
        'rows.*.lrn' => ['present', 'string', 'max:64'],
        'rows.*.full_name' => ['present', 'string', 'max:255'],
        'rows.*.grade_level' => ['present', 'string', 'max:100'],
        'rows.*.section' => ['present', 'string', 'max:100'],
    ];

    public function preview(Request $request, StudentImportService $service): JsonResponse
    {
        $validated = Validator::make($request->all(), self::ROW_RULES)->validate();

        return response()->json(['data' => $service->preview($validated['rows'], (int) $request->user()->id)]);
    }

    public function apply(Request $request, StudentImportService $service): JsonResponse
    {
        $validated = Validator::make($request->all(), self::ROW_RULES + [
            'previewToken' => ['required', 'string', 'max:4096'],
            'idempotencyKey' => ['required', 'uuid'],
            'sourceFileName' => ['nullable', 'string', 'max:255'],
            'inactiveStudentIds' => ['present', 'array', 'max:5000'],
            'inactiveStudentIds.*' => ['required', 'integer', 'min:1'],
        ])->validate();

        return response()->json(['data' => $service->apply(
            $validated['rows'],
            $validated['inactiveStudentIds'],
            $validated['idempotencyKey'],
            $validated['sourceFileName'] ?? null,
            (int) $request->user()->id,
            $validated['previewToken'],
        )]);
    }
}
