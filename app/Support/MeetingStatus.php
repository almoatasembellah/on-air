<?php

namespace App\Support;

use App\Events\StatusChanged;
use App\Models\Meeting;
use App\Models\User;
use Carbon\CarbonImmutable;

/**
 * Automatic "Busy" while a meeting is running.
 *  - start(): when the meeting starts, its owner and attendees who are "Available" become "Busy"
 *    ("In a meeting: <title>"). Do not disturb / a Busy they chose themselves is never touched.
 *  - finish(): someone presses "Meeting done" → the meeting gets its end time and everyone it made Busy
 *    goes back to "Available" (their default).
 *  - Safety net: if nobody presses it, the automatic Busy ends at midnight, so nobody stays Busy overnight.
 */
class MeetingStatus
{
    /** How long after its start a meeting can still switch people to Busy (if the scheduler was briefly down). */
    public const START_WINDOW_MINUTES = 240;

    public static function start(Meeting $meeting): int
    {
        $until = $meeting->starts_at->copy()->endOfDay();
        $ids = $meeting->attendees->pluck('id')->push($meeting->owner_id)->unique();
        $changed = 0;

        User::whereIn('id', $ids)->where('is_active', true)
            // Available people, or people already on an automatic Busy (back-to-back meetings).
            ->where(fn ($q) => $q->where('status', 'available')->orWhereNotNull('auto_status_until'))
            ->get()
            ->each(function (User $u) use ($meeting, $until, &$changed) {
                $u->update([
                    'status' => 'busy',
                    'status_message' => mb_substr(__('push.in_meeting', ['title' => $meeting->title], $u->locale ?? 'ar'), 0, 120),
                    'auto_status_until' => $until,
                    'auto_meeting_id' => $meeting->id,
                ]);
                Realtime::broadcast(new StatusChanged($u->toCard()));
                $changed++;
            });

        return $changed;
    }

    /** "Meeting done": stamp the end time and give everyone it made Busy their Available status back. */
    public static function finish(Meeting $meeting): int
    {
        if (! $meeting->ends_at) {
            $meeting->forceFill(['ends_at' => now()])->saveQuietly();
        }

        return self::release(User::where('auto_meeting_id', $meeting->id)->get());
    }

    /** Automatic Busy past its safety time → Available. */
    public static function expire(?CarbonImmutable $now = null): int
    {
        return self::release(User::whereNotNull('auto_status_until')->where('auto_status_until', '<=', $now ?? now())->get());
    }

    private static function release($users): int
    {
        $users->each(function (User $u) {
            $u->update(['status' => 'available', 'status_message' => null, 'auto_status_until' => null, 'auto_meeting_id' => null]);
            Realtime::broadcast(new StatusChanged($u->toCard()));
        });

        return $users->count();
    }
}
