<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Automatic "Busy" while in a meeting.
 *  - meetings.status_applied_at: the meeting already switched its people to Busy (applied once per start time).
 *  - users.auto_status_until: this person's Busy was set automatically and goes back to Available at this time
 *    (cleared as soon as they change their status themselves).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('meetings', fn (Blueprint $t) => $t->timestamp('status_applied_at')->nullable()->after('reminded_at'));
        Schema::table('users', fn (Blueprint $t) => $t->timestamp('auto_status_until')->nullable()->after('status_message'));
    }

    public function down(): void
    {
        Schema::table('meetings', fn (Blueprint $t) => $t->dropColumn('status_applied_at'));
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('auto_status_until'));
    }
};
