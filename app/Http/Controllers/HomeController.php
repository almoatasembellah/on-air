<?php

namespace App\Http\Controllers;

use App\Models\Call;
use App\Models\Meeting;
use App\Models\Task;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * First page: three cards — my tasks, my calls, my meetings. Everything else lives on the "Today" page.
 * Each card only loads if the person's permissions allow that section.
 */
class HomeController extends Controller
{
    public function __invoke(Request $request)
    {
        $me = $request->user();

        $tasks = $me->may('tasks.view')
            ? Task::with('creator')->where('user_id', $me->id)
                ->where(fn ($q) => $q->where('done', false)->orWhere('completed_at', '>=', now()->startOfDay()))
                ->orderBy('done')->orderBy('due_at')->take(30)->get()->map->toCard($me)
            : null;

        $calls = $me->may('calls.view')
            ? Call::with('logger')->where('for_user_id', $me->id)->where('status', 'pending')
                ->orderByRaw("FIELD(priority, 'urgent', 'high', 'normal', 'low')")->latest('called_at')->take(20)->get()
                ->map(fn (Call $c) => [
                    ...$c->only(['id', 'caller_name', 'phone', 'company', 'notes', 'priority', 'status', 'for_user_id', 'logged_by', 'contact_id']),
                    'called_at' => $c->called_at->format('Y-m-d\TH:i'),
                    'logger' => $c->logger?->name,
                    'can_edit' => $me->mayOn('calls.edit', [$c->for_user_id, $c->logged_by]),
                ])
            : null;

        $meetings = $me->may('meetings.view')
            ? Meeting::with(['owner', 'creator', 'attendees'])
                ->where(fn ($q) => $q->involving($me->id)
                    ->when($me->mayAll('meetings.create'), fn ($w) => $w->orWhere('created_by', $me->id)))
                ->where('starts_at', '>=', now()->startOfDay())->orderBy('starts_at')->take(12)->get()
                ->map(fn (Meeting $m) => $m->toEvent($me))
            : null;

        return Inertia::render('Home', compact('tasks', 'calls', 'meetings'));
    }
}
