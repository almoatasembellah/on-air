<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('meetings', function (Blueprint $table) {
            // Minutes before the start to remind people (null = no reminder).
            $table->unsignedSmallInteger('remind_minutes')->nullable()->default(10)->after('color');
            // Set once the reminder went out; cleared when the time or the reminder changes.
            $table->timestamp('reminded_at')->nullable()->after('remind_minutes');
        });
    }

    public function down(): void
    {
        Schema::table('meetings', function (Blueprint $table) {
            $table->dropColumn(['remind_minutes', 'reminded_at']);
        });
    }
};
