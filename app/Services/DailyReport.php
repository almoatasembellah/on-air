<?php

namespace App\Services;

use App\Models\Call;
use App\Models\HelpRequest;
use App\Models\Meeting;
use App\Models\Task;
use App\Models\User;
use Carbon\CarbonImmutable;

/** Builds the "today summary + what to do tomorrow" report for one user. */
class DailyReport
{
    public function build(User $user, CarbonImmutable $date, ?User $viewer = null): array
    {
        $viewer ??= $user;
        $dayStart = $date->startOfDay();
        $dayEnd = $date->endOfDay();
        $tomorrowStart = $dayStart->addDay();
        $tomorrowEnd = $tomorrowStart->endOfDay();

        $meetings = fn ($from, $to) => Meeting::with(['owner', 'creator', 'attendees'])
            ->involving($user->id)->between($from, $to)->orderBy('starts_at')->get()
            ->map(fn (Meeting $m) => [
                'id' => $m->id,
                'title' => $m->title,
                'location' => $m->location,
                'color' => $m->color,
                'start' => $m->starts_at->format('H:i'),
                'attendees' => $m->attendees->pluck('name'),
            ]);

        $callsToday = Call::with('logger')->where('for_user_id', $user->id)
            ->whereBetween('called_at', [$dayStart, $dayEnd])->orderByDesc('called_at')->get();

        $callShape = fn (Call $c) => [
            'id' => $c->id,
            'caller_name' => $c->caller_name,
            'phone' => $c->phone,
            'company' => $c->company,
            'notes' => $c->notes,
            'priority' => $c->priority,
            'status' => $c->status,
            'time' => $c->called_at->format('H:i'),
            'date' => $c->called_at->format('Y-m-d'),
        ];

        $pendingCalls = Call::where('for_user_id', $user->id)->where('status', 'pending')
            ->where('called_at', '<=', $dayEnd)
            ->orderByRaw("FIELD(priority, 'urgent', 'high', 'normal', 'low')")->get();

        $tasks = fn () => Task::with('creator')->where('user_id', $user->id);
        // Finished today (whatever its deadline was): this is what "sends it to the daily report".
        $finished = $tasks()->whereBetween('completed_at', [$dayStart, $dayEnd])->orderBy('completed_at')->get();
        // Still open and due by the end of today (including overdue ones).
        $open = $tasks()->where('done', false)->where('due_at', '<=', $dayEnd)->orderBy('due_at')->get();
        $tomorrowTasks = $tasks()->where('done', false)->whereBetween('due_at', [$tomorrowStart, $tomorrowEnd])->orderBy('due_at')->get();

        $helpCount = HelpRequest::where(fn ($q) => $q->where('from_user_id', $user->id)->orWhere('to_user_id', $user->id))
            ->whereBetween('created_at', [$dayStart, $dayEnd])->count();

        $todayMeetings = $meetings($dayStart, $dayEnd);

        return [
            'user' => $user->toCard(),
            'date' => $dayStart->toDateString(),
            'tomorrow' => $tomorrowStart->toDateString(),
            'stats' => [
                'meetings' => $todayMeetings->count(),
                'calls' => $callsToday->count(),
                'calls_pending' => $pendingCalls->count(),
                'tasks_done' => $finished->count(),
                'tasks_open' => $open->count(),
                'help' => $helpCount,
            ],
            'today' => [
                'meetings' => $todayMeetings,
                'calls' => $callsToday->map($callShape)->values(),
                'tasks_done' => $finished->map->toCard($viewer)->values(),
                'tasks_open' => $open->map->toCard($viewer)->values(),
            ],
            'next' => [
                'meetings' => $meetings($tomorrowStart, $tomorrowEnd),
                'tasks' => $tomorrowTasks->map->toCard($viewer)->values(),
                'calls' => $pendingCalls->map($callShape)->values(),
            ],
        ];
    }
}
