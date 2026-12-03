<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('backup_records', function (Blueprint $table): void {
            $table->foreignId('verified_by')->nullable()->after('requested_by')->constrained('users')->nullOnDelete();
            $table->timestamp('verified_at')->nullable()->after('completed_at');
            $table->index('started_at', 'backup_records_started_at_idx');
            $table->timestamp('completed_at')->nullable()->change();
        });

        Schema::create('backup_locations', function (Blueprint $table): void {
            $table->id();
            $table->string('label', 80);
            $table->text('path');
            $table->char('normalized_path_hash', 64)->unique();
            $table->boolean('enabled')->default(true)->index();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('backup_location_results', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('backup_record_id')->constrained('backup_records')->restrictOnDelete();
            $table->foreignId('backup_location_id')->constrained('backup_locations')->restrictOnDelete();
            $table->string('result', 20);
            $table->string('file_name')->nullable();
            $table->text('relative_path')->nullable();
            $table->unsignedBigInteger('size_bytes')->nullable();
            $table->char('checksum_sha256', 64)->nullable();
            $table->string('error', 250)->nullable();
            $table->timestamps();
            $table->unique(['backup_record_id', 'backup_location_id'], 'backup_loc_result_pair_unique');
            $table->index(['backup_location_id', 'result', 'created_at'], 'backup_loc_result_recent_idx');
        });

    }

    public function down(): void
    {
        Schema::dropIfExists('backup_location_results');
        Schema::dropIfExists('backup_locations');
        DB::table('backup_records')->whereNull('completed_at')->update(['completed_at' => DB::raw('started_at'), 'result' => 'failed', 'error' => 'Backup was incomplete when the backup schema migration was rolled back.']);
        Schema::table('backup_records', function (Blueprint $table): void {
            $table->dropIndex('backup_records_started_at_idx');
            $table->dropConstrainedForeignId('verified_by');
            $table->dropColumn('verified_at');
            $table->timestamp('completed_at')->nullable(false)->change();
        });
    }
};
