<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('guardians', function (Blueprint $table): void {
            $table->boolean('sms_reminder_opted_in')->default(false)->after('mobile');
            $table->timestamp('sms_reminder_opted_in_at')->nullable()->after('sms_reminder_opted_in');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('guardians', function (Blueprint $table): void {
            $table->dropColumn(['sms_reminder_opted_in', 'sms_reminder_opted_in_at']);
        });
    }
};
