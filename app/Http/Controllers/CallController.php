<?php

namespace App\Http\Controllers;

use App\Models\Call;
use App\Models\User;
use App\Notifications\OfficeAlert;
use App\Support\Realtime;
use Illuminate\Http\Request;
use Inertia\Inertia;

class CallController extends Controller
{
    public function index(Request $request)
    {
        $me = $request->user();
        $filters = $request->validate([
            'status' => ['nullable', 'in:all,pending,done'],
            'priority' => ['nullable', 'in:all,low,normal,high,urgent'],
            'user' => ['nullable', 'integer'],
            'q' => ['nullable', 'string', 'max:100'],
        ]);

        $query = Call::with(['forUser', 'logger']);

        $userFilter = (int) ($filters['user'] ?? ($me->canManageOthers() ? 0 : $me->id));
        if (! $me->canManageOthers()) {
            $userFilter = $me->id;
        }
        if ($userFilter) {
            $query->where('for_user_id', $userFilter);
        }
        if (($filters['status'] ?? 'all') !== 'all') {
            $query->where('status', $filters['status']);
        }
        if (($filters['priority'] ?? 'all') !== 'all') {
            $query->where('priority', $filters['priority']);
        }
        if ($q = $filters['q'] ?? null) {
            $query->where(fn ($w) => $w->where('caller_name', 'like', "%{$q}%")
                ->orWhere('phone', 'like', "%{$q}%")
                ->orWhere('company', 'like', "%{$q}%"));
        }

        $calls = $query->orderByRaw("status = 'done'")->latest('called_at')->paginate(15)->withQueryString()
            ->through(fn (Call $c) => [
                ...$c->only(['id', 'caller_name', 'phone', 'company', 'notes', 'priority', 'status', 'for_user_id']),
                'called_at' => $c->called_at->format('Y-m-d\TH:i'),
                'for_user' => $c->forUser?->name,
                'logger' => $c->logger?->name,
            ]);

        return Inertia::render('Calls', [
            'calls' => $calls,
            'filters' => [
                'status' => $filters['status'] ?? 'all',
                'priority' => $filters['priority'] ?? 'all',
                'user' => $userFilter,
                'q' => $filters['q'] ?? '',
            ],
        ]);
    }

    public function store(Request $request)
    {
        $me = $request->user();
        $data = $this->validated($request);
        $data['for_user_id'] = $me->canManageOthers() ? $data['for_user_id'] : $me->id;

        $call = Call::create([...$data, 'logged_by' => $me->id, 'status' => 'pending']);

        if ($call->for_user_id != $me->id) {
            Realtime::notify(User::find($call->for_user_id), new OfficeAlert(
                type: 'call',
                title: $call->caller_name,
                body: trim($call->phone.' · '.($call->notes ?? ''), ' ·'),
                level: in_array($call->priority, ['high', 'urgent'], true) ? 'important' : 'info',
                url: '/calls',
                extra: ['priority' => $call->priority, 'actor' => $me->name],
            ));
        }

        return back()->with('success', 'call.saved');
    }

    public function update(Request $request, Call $call)
    {
        $me = $request->user();
        abort_unless($me->canManageOthers() || $call->for_user_id == $me->id, 403);

        if ($request->has('status') && count($request->all()) === 1) {
            $call->update($request->validate(['status' => ['required', 'in:pending,done']]));
        } else {
            $data = $this->validated($request);
            if (! $me->canManageOthers()) {
                unset($data['for_user_id']);
            }
            $call->update($data);
        }

        return back()->with('success', 'call.updated');
    }

    public function destroy(Request $request, Call $call)
    {
        abort_unless($request->user()->canManageOthers() || $call->logged_by == $request->user()->id, 403);
        $call->delete();

        return back()->with('success', 'call.deleted');
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'caller_name' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'max:30', 'regex:/^[0-9+\-\s()]{5,30}$/'],
            'company' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'priority' => ['required', 'in:low,normal,high,urgent'],
            'for_user_id' => ['required', 'exists:users,id'],
            'called_at' => ['required', 'date'],
        ]);
    }
}
