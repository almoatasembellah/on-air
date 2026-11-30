<?php

use App\Models\Meeting;
use App\Models\User;
use App\Notifications\OfficeAlert;
use App\Services\DailyReport;
use App\Support\MeetingStatus;
use App\Support\Realtime;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

/*
 * End-of-day summary (Sun–Thu, Egyptian work week): every active user gets a notification linking to
 * their report (today's numbers + what to do tomorrow).
 */
Artisan::command('office:daily-report', function (DailyReport $reports) {
    $today = CarbonImmutable::today();

    User::where('is_active', true)->each(function (User $user) use ($reports, $today) {
        $r = $reports->build($user, $today);

        Realtime::notify($user, new OfficeAlert(
            type: 'report',
            title: $today->toDateString(),
            level: 'info',
            url: '/reports?date='.$today->toDateString(),
            extra: [
                'meetings' => $r['stats']['meetings'],
                'calls' => $r['stats']['calls'],
                'pending' => $r['stats']['calls_pending'],
                'tomorrow' => $r['next']['meetings']->count(),
            ],
        ));
    });

    $this->info('Daily reports sent.');
})->purpose('Send the end-of-day summary notification to every user');

Schedule::command('office:daily-report')->days([0, 1, 2, 3, 4])->dailyAt(config('office.report_time', '17:00'))
    ->timezone(config('app.timezone'));

/*
 * Meeting reminders: every minute, people in a meeting that starts within its reminder window
 * (owner, attendees, and whoever booked it) get a live alert once.
 */
Artisan::command('office:meeting-reminders', function () {
    $now = CarbonImmutable::now();
    $sent = 0;

    Meeting::with('attendees')
        ->whereNotNull('remind_minutes')
        ->whereNull('reminded_at')
        ->where('all_day', false)
        ->where('starts_at', '>', $now)
        ->where('starts_at', '<=', $now->addMinutes(max(Meeting::REMIND_OPTIONS)))
        ->get()
        ->filter(fn (Meeting $m) => $m->starts_at->copy()->subMinutes($m->remind_minutes)->lte($now))
        ->each(function (Meeting $m) use ($now, &$sent) {
            // Claim the meeting first so two overlapping runs never send twice.
            if (! Meeting::whereKey($m->id)->whereNull('reminded_at')->update(['reminded_at' => $now])) {
                return;
            }

            $ids = $m->attendees->pluck('id')->push($m->owner_id, $m->created_by)->unique();
            $minutes = max(1, (int) ceil($now->diffInSeconds($m->starts_at) / 60));

            Realtime::notify(User::whereIn('id', $ids)->where('is_active', true)->get(), new OfficeAlert(
                type: 'reminder',
                title: $m->title,
                body: $m->location ?? '',
                level: 'important',
                url: '/meetings',
                extra: ['minutes' => $minutes, 'time' => $m->starts_at->format('H:i'), 'meeting_id' => $m->id],
            ));
            $sent++;
        });

    $this->info("Reminders sent for {$sent} meeting(s).");
})->purpose('Remind people shortly before their meetings start');

Schedule::command('office:meeting-reminders')->everyMinute()->withoutOverlapping();

/*
 * Automatic status: when a meeting starts, its owner and attendees who are "Available" become "Busy".
 * They go back to "Available" when someone presses "Meeting done" (see App\Support\MeetingStatus),
 * or at midnight if nobody does.
 */
Artisan::command('office:meeting-status', function () {
    $now = CarbonImmutable::now();
    $busy = 0;

    Meeting::with('attendees')
        ->whereNull('status_applied_at')
        ->whereNull('ends_at')                       // already marked done
        ->where('all_day', false)
        ->where('starts_at', '<=', $now)
        ->where('starts_at', '>', $now->subMinutes(MeetingStatus::START_WINDOW_MINUTES))
        ->orderBy('starts_at')
        ->get()
        ->each(function (Meeting $m) use ($now, &$busy) {
            // Claim it first so two overlapping runs never apply it twice.
            if (Meeting::whereKey($m->id)->whereNull('status_applied_at')->update(['status_applied_at' => $now])) {
                $busy += MeetingStatus::start($m);
            }
        });

    $freed = MeetingStatus::expire($now);
    $this->info("Busy: {$busy}, back to available: {$freed}.");
})->purpose('Switch people to Busy when their meeting starts (back to Available on "Meeting done")');

Schedule::command('office:meeting-status')->everyMinute()->withoutOverlapping();

/* Board register: load an Excel sheet (the old "مجلس ادارة" file or an export) from the command line. */
Artisan::command('office:board-import {file} {--fresh : Delete the current register first}', function (string $file) {
    if (! is_file($file)) {
        return $this->error("File not found: {$file}");
    }
    if ($this->option('fresh')) {
        \App\Models\BoardItem::query()->delete();
    }
    $admin = \App\Models\User::whereHas('role', fn ($q) => $q->where('is_system', true))->orderBy('id')->value('id');
    $r = app(\App\Services\BoardSheet::class)->import($file, $admin);
    $this->info("Added: {$r['added']}, skipped: {$r['skipped_count']}".($r['skipped'] ? ' (rows '.implode(', ', $r['skipped']).')' : ''));
})->purpose('Import the board register from an Excel file');
