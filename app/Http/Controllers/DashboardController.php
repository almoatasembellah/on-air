<?php

namespace App\Http\Controllers;

use App\Models\Announcement;
use App\Models\Call;
use App\Models\Meeting;
use App\Models\Task;
use Illuminate\Http\Request;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function __invoke(Request $request)
    {
        $user = $request->user();
        $start = now()->startOfDay();
        $end = now()->endOfDay();

        $meetings = Meeting::with(['owner', 'creator', 'attendees'])
            ->where(fn ($q) => $q->involving($user->id)
                // Secretaries/admins also see the meetings they booked for others.
                ->when($user->canManageOthers(), fn ($w) => $w->orWhere('created_by', $user->id)))
            ->between($start, $end)->orderBy('starts_at')->get()
            ->map->toEvent();

        $calls = Call::with('logger')->where('for_user_id', $user->id)->where('status', 'pending')
            ->orderByRaw("FIELD(priority, 'urgent', 'high', 'normal', 'low')")
            ->latest('called_at')->take(6)->get()
            ->map(fn ($c) => [
                ...$c->only(['id', 'caller_name', 'phone', 'company', 'notes', 'priority', 'status']),
                'called_at' => $c->called_at->toIso8601String(),
                'logger' => $c->logger?->name,
            ]);

        $tasks = Task::where('user_id', $user->id)
            ->where(fn ($q) => $q->whereDate('due_date', today())
                ->orWhere(fn ($o) => $o->whereDate('due_date', '<', today())->where('done', false)))
            ->orderBy('done')->orderByRaw("FIELD(priority, 'urgent', 'high', 'normal', 'low')")->get();

        $announcements = Announcement::with('sender')->visibleTo($user->id)->latest()->take(3)->get()
            ->map(fn ($a) => [
                ...$a->only(['id', 'title', 'body', 'level']),
                'sender' => $a->sender?->name,
                'created_at' => $a->created_at->toIso8601String(),
            ]);

        return Inertia::render('Dashboard', [
            'meetings' => $meetings,
            'calls' => $calls,
            'tasks' => $tasks,
            'announcements' => $announcements,
        ]);
    }
}
