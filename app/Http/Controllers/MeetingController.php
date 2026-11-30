<?php

namespace App\Http\Controllers;

use App\Models\Meeting;
use App\Models\User;
use App\Notifications\OfficeAlert;
use App\Support\MeetingStatus;
use App\Support\Realtime;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * Permissions: meetings.view / create / edit / delete
 *   own = their own meetings (they own, attend or booked), all = everyone's.
 * Meetings only have a start time.
 */
class MeetingController extends Controller
{
    /** Meeting cards grouped by day. Upcoming (from today) or past. */
    public function index(Request $request)
    {
        $me = $request->user();
        abort_unless($me->may('meetings.view'), 403);

        $filters = $request->validate([
            'when' => ['nullable', 'in:upcoming,past'],
            'user' => ['nullable', 'integer'],
        ]);
        $when = $filters['when'] ?? 'upcoming';
        // People who can see everyone's meetings start on the whole office (0).
        $userId = $me->mayAll('meetings.view') ? (int) ($filters['user'] ?? 0) : $me->id;

        $query = Meeting::with(['owner', 'creator', 'attendees']);
        if ($userId !== 0) {
            $query->where(fn ($q) => $q->involving($userId)
                ->when($userId === $me->id && $me->mayAll('meetings.create'), fn ($w) => $w->orWhere('created_by', $me->id)));
        }
        $when === 'upcoming'
            ? $query->where('starts_at', '>=', now()->startOfDay())->orderBy('starts_at')
            : $query->where('starts_at', '<', now()->startOfDay())->orderByDesc('starts_at');

        return Inertia::render('Meetings', [
            'meetings' => $query->paginate(30)->withQueryString()->through(fn (Meeting $m) => $m->toEvent($me)),
            'filters' => ['when' => $when, 'user' => $userId],
        ]);
    }

    public function store(Request $request)
    {
        $me = $request->user();
        abort_unless($me->may('meetings.create'), 403);
        $data = $this->validated($request);

        $meeting = Meeting::create([
            ...collect($data)->except('attendees')->all(),
            'owner_id' => $me->mayAll('meetings.create') ? ($data['owner_id'] ?? $me->id) : $me->id,
            'created_by' => $me->id,
        ]);
        $meeting->attendees()->sync($data['attendees'] ?? []);

        $this->notifyPeople($meeting, $me, 'created');

        return back()->with('success', 'meeting.saved');
    }

    public function update(Request $request, Meeting $meeting)
    {
        $me = $request->user();
        abort_unless($me->mayOn('meetings.edit', [$meeting->owner_id, $meeting->created_by]), 403);

        $data = $this->validated($request);
        if (! $me->mayAll('meetings.edit')) {
            unset($data['owner_id']);
        }
        $meeting->update(collect($data)->except('attendees')->all());
        $meeting->attendees()->sync($data['attendees'] ?? []);

        $this->notifyPeople($meeting->fresh('attendees'), $me, 'updated');

        return back()->with('success', 'meeting.updated');
    }

    /** "Meeting done": the meeting gets its end time and everyone it made Busy is Available again. */
    public function done(Request $request, Meeting $meeting)
    {
        $meeting->load('attendees');
        abort_unless($meeting->canFinish($request->user()), 403);
        abort_if($meeting->starts_at->isFuture(), 422);
        MeetingStatus::finish($meeting);

        return back()->with('success', 'meeting.done');
    }

    public function destroy(Request $request, Meeting $meeting)
    {
        abort_unless($request->user()->mayOn('meetings.delete', [$meeting->owner_id, $meeting->created_by]), 403);
        MeetingStatus::finish($meeting);   // give people their status back first
        $meeting->delete();

        return back()->with('success', 'meeting.deleted');
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'location' => ['nullable', 'string', 'max:255'],
            'starts_at' => ['required', 'date'],
            'color' => ['required', 'in:blue,violet,green,amber,rose,teal'],
            'remind_minutes' => ['nullable', 'integer', 'in:'.implode(',', Meeting::REMIND_OPTIONS)],
            'owner_id' => ['nullable', 'exists:users,id'],
            'attendees' => ['array'],
            'attendees.*' => ['integer', 'exists:users,id'],
        ]);
    }

    private function notifyPeople(Meeting $meeting, User $actor, string $action): void
    {
        $ids = $meeting->attendees->pluck('id')->push($meeting->owner_id)->unique()->reject(fn ($id) => $id == $actor->id);
        if ($ids->isEmpty()) {
            return;
        }

        Realtime::notify(User::whereIn('id', $ids)->get(), new OfficeAlert(
            type: 'meeting',
            title: $meeting->title,
            body: $meeting->starts_at->format('Y-m-d H:i').($meeting->location ? ', '.$meeting->location : ''),
            url: '/meetings',
            extra: ['action' => $action, 'actor' => $actor->name],
        ));
    }
}
