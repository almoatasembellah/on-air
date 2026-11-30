<?php

namespace App\Http\Controllers;

use App\Models\Call;
use App\Models\Contact;
use App\Models\User;
use App\Notifications\OfficeAlert;
use App\Support\Realtime;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * Permissions: calls.view / create / edit / delete
 *   own = calls for them (or logged by them), all = every call / logging for anyone.
 */
class CallController extends Controller
{
    public function index(Request $request)
    {
        $me = $request->user();
        abort_unless($me->may('calls.view'), 403);

        $filters = $request->validate([
            'status' => ['nullable', 'in:all,pending,done'],
            'priority' => ['nullable', 'in:all,low,normal,high,urgent'],
            'user' => ['nullable', 'integer'],
            'q' => ['nullable', 'string', 'max:100'],
            'contact' => ['nullable', 'integer'],
        ]);

        $query = Call::with(['forUser', 'logger']);

        $userFilter = $me->mayAll('calls.view') ? (int) ($filters['user'] ?? 0) : $me->id;
        if ($userFilter) {
            $query->where('for_user_id', $userFilter);
        }
        if (($filters['status'] ?? 'all') !== 'all') {
            $query->where('status', $filters['status']);
        }
        if (($filters['priority'] ?? 'all') !== 'all') {
            $query->where('priority', $filters['priority']);
        }
        if ($contactId = (int) ($filters['contact'] ?? 0)) {
            $query->where('contact_id', $contactId);
        }
        if ($q = $filters['q'] ?? null) {
            $query->where(fn ($w) => $w->where('caller_name', 'like', "%{$q}%")
                ->orWhere('phone', 'like', "%{$q}%")
                ->orWhere('company', 'like', "%{$q}%"));
        }

        $calls = $query->orderByRaw("status = 'done'")->latest('called_at')->paginate(12)->withQueryString()
            ->through(fn (Call $c) => [
                ...$c->only(['id', 'caller_name', 'phone', 'company', 'notes', 'priority', 'status', 'for_user_id', 'logged_by']),
                'called_at' => $c->called_at->format('Y-m-d\TH:i'),
                'for_user' => $c->forUser?->name,
                'logger' => $c->logger?->name,
                'can_edit' => $me->mayOn('calls.edit', [$c->for_user_id, $c->logged_by]),
                'can_delete' => $me->mayOn('calls.delete', [$c->for_user_id, $c->logged_by]),
            ]);

        return Inertia::render('Calls', [
            'calls' => $calls,
            'filters' => [
                'status' => $filters['status'] ?? 'all',
                'priority' => $filters['priority'] ?? 'all',
                'user' => $userFilter,
                'q' => $filters['q'] ?? '',
                'contact' => (int) ($filters['contact'] ?? 0),
            ],
            'contact' => ! empty($filters['contact']) ? Contact::find($filters['contact'])?->toCard() : null,
        ]);
    }

    public function store(Request $request)
    {
        $me = $request->user();
        abort_unless($me->may('calls.create'), 403);

        $data = $this->validated($request);
        $data['for_user_id'] = $me->mayAll('calls.create') ? $data['for_user_id'] : $me->id;

        // Every number that calls is saved in the shared directory (or linked to its existing entry).
        $contact = Contact::remember($data['caller_name'], $data['phone'], $data['company'] ?? null, $me->id, $data['called_at']);
        $call = Call::create([...$data, 'contact_id' => $contact->id, 'logged_by' => $me->id, 'status' => 'pending']);

        if ($call->for_user_id != $me->id) {
            Realtime::notify(User::find($call->for_user_id), new OfficeAlert(
                type: 'call',
                title: $call->caller_name,
                body: trim($call->phone.', '.($call->notes ?? ''), ', '),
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
        abort_unless($me->mayOn('calls.edit', [$call->for_user_id, $call->logged_by]), 403);

        if ($request->has('status') && count($request->all()) === 1) {
            $call->update($request->validate(['status' => ['required', 'in:pending,done']]));
        } else {
            $data = $this->validated($request);
            if (! $me->mayAll('calls.edit')) {
                unset($data['for_user_id']);
            }
            $contact = Contact::remember($data['caller_name'], $data['phone'], $data['company'] ?? null, $me->id, $data['called_at']);
            $call->update([...$data, 'contact_id' => $contact->id]);
        }

        return back()->with('success', 'call.updated');
    }

    public function destroy(Request $request, Call $call)
    {
        abort_unless($request->user()->mayOn('calls.delete', [$call->for_user_id, $call->logged_by]), 403);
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
