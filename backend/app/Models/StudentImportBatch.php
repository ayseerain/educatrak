<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class StudentImportBatch extends Model
{
    protected $fillable = [
        'uuid',
        'imported_by',
        'school_year_id',
        'source_filename',
        'idempotency_key',
        'request_hash',
        'status',
        'total_rows',
        'created_count',
        'updated_count',
        'reactivated_count',
        'deactivated_count',
        'unchanged_count',
        'blocked_count',
        'result',
        'applied_at',
    ];

    protected function casts(): array
    {
        return [
            'result' => 'array',
            'applied_at' => 'datetime',
        ];
    }
}
