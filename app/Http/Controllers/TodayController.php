<?php

namespace App\Http\Controllers;

use App\Models\Announcement;
use App\Models\Call;
use App\Models\Meeting;
use App\Models\Task;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * "Today" page: the office at a glance — today's numbers, today's agenda, who is available,
 * latest announcements and what was finished today. Personal to-dos are on the Home page.
 */
class TodayController extends Controller
{
    public function __invoke(Request $request)
    {
        $user = $request->user();
        $start = now()->startOfDay();
        $end = now()->endOfDay();

        $meetings = $user->may('meetings.view')
            ? Meeting::with(['owner', 'creator', 'attendees'])
                ->where(fn ($q) => $q->involving($user->id)
                    // People who book for others also see the meetings they booked.
                    ->when($user->mayAll('meetings.create'), fn ($w) => $w->orWhere('created_by', $user->id)))
                ->between($start, $end)->orderBy('starts_at')->get()
                ->map(fn ($m) => $m->toEvent($user))
            : [];

        $calls = $user->may('calls.view') ? [
            'today' => Call::where('for_user_id', $user->id)->whereBetween('called_at', [$start, $end])->count(),
            'pending' => Call::where('for_user_id', $user->id)->where('status', 'pending')->count(),
        ] : null;

        // Tasks I finished today (they also go into today's report) and how many are still open.
        $tasks = $user->may('tasks.view')
            ? Task::where('user_id', $user->id)->whereBetween('completed_at', [$start, $end])
                ->orderByDesc('completed_at')->get()->map->toCard($user)
            : [];
        $tasksOpen = $user->may('tasks.view') ? Task::where('user_id', $user->id)->where('done', false)->count() : 0;
        $tasksOverdue = $user->may('tasks.view') ? Task::where('user_id', $user->id)->where('done', false)->where('due_at', '<', now())->count() : 0;

        $announcements = $user->may('announcements.view')
            ? Announcement::with('sender')->visibleTo($user->id)->latest()->take(3)->get()
                ->map(fn ($a) => [
                    ...$a->only(['id', 'title', 'body', 'level']),
                    'sender' => $a->sender?->name,
                    'created_at' => $a->created_at->toIso8601String(),
                ])
            : [];

        return Inertia::render('Today', [
            'meetings' => $meetings,
            'calls' => $calls,
            'tasks' => $tasks,
            'tasksOpen' => $tasksOpen,
            'tasksOverdue' => $tasksOverdue,
            'announcements' => $announcements,
        ]);
    }
}
