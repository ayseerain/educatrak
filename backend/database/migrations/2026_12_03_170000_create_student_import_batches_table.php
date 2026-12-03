<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('student_import_batches', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('imported_by')->constrained('users')->restrictOnDelete();
            $table->foreignId('school_year_id')->nullable()->constrained()->nullOnDelete();
            $table->string('source_filename', 255)->nullable();
            $table->string('idempotency_key', 64);
            $table->char('request_hash', 64);
            $table->string('status', 20)->default('applied');
            $table->unsignedInteger('total_rows')->default(0);
            $table->unsignedInteger('created_count')->default(0);
            $table->unsignedInteger('updated_count')->default(0);
            $table->unsignedInteger('reactivated_count')->default(0);
            $table->unsignedInteger('deactivated_count')->default(0);
            $table->unsignedInteger('unchanged_count')->default(0);
            $table->unsignedInteger('blocked_count')->default(0);
            $table->json('result');
            $table->timestamp('applied_at');
            $table->timestamps();
            $table->unique(['imported_by', 'idempotency_key'], 'student_import_idempotency_unique');
            $table->index(['imported_by', 'applied_at'], 'student_import_actor_time_index');
        });
    }

    public function down(): void
    {
        if (Schema::hasTable('student_import_batches') && Schema::hasColumn('student_import_batches', 'id')
            && \Illuminate\Support\Facades\DB::table('student_import_batches')->exists()) {
            throw new LogicException('Student import history must be retained; restore a verified backup before considering schema reversal.');
        }

        Schema::dropIfExists('student_import_batches');
    }
};
