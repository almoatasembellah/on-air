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
    public function build(User $user, CarbonImmutable $date): array
    {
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
                'end' => $m->ends_at->format('H:i'),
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

        $tasksToday = Task::where('user_id', $user->id)->whereDate('due_date', $dayStart)->get();
        $tasksTomorrow = Task::where('user_id', $user->id)->whereDate('due_date', $tomorrowStart)
            ->where('done', false)->get();
        $overdue = Task::where('user_id', $user->id)->whereDate('due_date', '<', $dayStart)
            ->where('done', false)->get();

        $helpCount = HelpRequest::where(fn ($q) => $q->where('from_user_id', $user->id)->orWhere('to_user_id', $user->id))
            ->whereBetween('created_at', [$dayStart, $dayEnd])->count();

        $todayMeetings = $meetings($dayStart, $dayEnd);
        $minutes = Meeting::involving($user->id)->between($dayStart, $dayEnd)->get()
            ->sum(fn ($m) => $m->starts_at->diffInMinutes($m->ends_at));

        return [
            'user' => $user->toCard(),
            'date' => $dayStart->toDateString(),
            'tomorrow' => $tomorrowStart->toDateString(),
            'stats' => [
                'meetings' => $todayMeetings->count(),
                'meeting_minutes' => (int) $minutes,
                'calls' => $callsToday->count(),
                'calls_pending' => $pendingCalls->count(),
                'tasks_done' => $tasksToday->where('done', true)->count(),
                'tasks_total' => $tasksToday->count(),
                'help' => $helpCount,
            ],
            'today' => [
                'meetings' => $todayMeetings,
                'calls' => $callsToday->map($callShape)->values(),
                'tasks' => $tasksToday->values(),
            ],
            'next' => [
                'meetings' => $meetings($tomorrowStart, $tomorrowEnd),
                'tasks' => $tasksTomorrow->concat($overdue)->values(),
                'calls' => $pendingCalls->map($callShape)->values(),
            ],
        ];
    }
}
