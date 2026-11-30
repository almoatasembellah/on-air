<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Which meeting put this person on an automatic "Busy". When that meeting is marked done
 * (meetings.ends_at gets the time it was finished), these people go back to "Available".
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->foreignId('auto_meeting_id')->nullable()->after('auto_status_until')->constrained('meetings')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->dropConstrainedForeignId('auto_meeting_id'));
    }
};
