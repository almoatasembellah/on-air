<?php

use App\Models\User;
use App\Notifications\OfficeAlert;
use App\Services\DailyReport;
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
