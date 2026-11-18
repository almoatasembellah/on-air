<?php

namespace App\Http\Controllers;

use App\Models\Meeting;
use App\Models\User;
use App\Notifications\OfficeAlert;
use App\Support\Realtime;
use Illuminate\Http\Request;
use Inertia\Inertia;

class MeetingController extends Controller
{
    public function index(Request $request)
    {
        return Inertia::render('Calendar', [
            // Secretaries/admins start on the whole office (0); employees on their own calendar.
            'initialUser' => (int) $request->query('user', $request->user()->canManageOthers() ? 0 : $request->user()->id),
        ]);
    }

    /** JSON feed for FullCalendar. */
    public function events(Request $request)
    {
        $data = $request->validate([
            'start' => ['required', 'date'],
            'end' => ['required', 'date'],
            'user' => ['nullable', 'integer'],
        ]);

        $me = $request->user();
        $userId = (int) ($data['user'] ?? $me->id);

        // Only admin/secretary may browse other people's calendars, or "all" (0).
        if (! $me->canManageOthers()) {
            $userId = $me->id;
        }

        $query = Meeting::with(['owner', 'creator', 'attendees'])->between($data['start'], $data['end']);
        if ($userId !== 0) {
            $query->involving($userId);
        }

        return response()->json($query->orderBy('starts_at')->get()->map->toEvent());
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);
        $me = $request->user();

        $meeting = Meeting::create([
            ...collect($data)->except('attendees')->all(),
            'owner_id' => $me->canManageOthers() ? ($data['owner_id'] ?? $me->id) : $me->id,
            'created_by' => $me->id,
        ]);
        $meeting->attendees()->sync($data['attendees'] ?? []);

        $this->notifyPeople($meeting, $me, 'created');

        return back()->with('success', 'meeting.saved');
    }

    public function update(Request $request, Meeting $meeting)
    {
        $this->authorizeEdit($request->user(), $meeting);

        // Drag & drop / resize sends only times.
        if ($request->boolean('move_only')) {
            $data = $request->validate([
                'starts_at' => ['required', 'date'],
                'ends_at' => ['required', 'date', 'after:starts_at'],
                'all_day' => ['boolean'],
            ]);
            $meeting->update($data);
        } else {
            $data = $this->validated($request);
            if (! $request->user()->canManageOthers()) {
                unset($data['owner_id']);
            }
            $meeting->update(collect($data)->except('attendees')->all());
            $meeting->attendees()->sync($data['attendees'] ?? []);
        }

        $this->notifyPeople($meeting->fresh('attendees'), $request->user(), 'updated');

        return back()->with('success', 'meeting.updated');
    }

    public function destroy(Request $request, Meeting $meeting)
    {
        $this->authorizeEdit($request->user(), $meeting);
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
            'ends_at' => ['required', 'date', 'after:starts_at'],
            'all_day' => ['boolean'],
            'color' => ['required', 'in:blue,violet,green,amber,rose,teal'],
            'owner_id' => ['nullable', 'exists:users,id'],
            'attendees' => ['array'],
            'attendees.*' => ['integer', 'exists:users,id'],
        ]);
    }

    private function authorizeEdit(User $user, Meeting $meeting): void
    {
        abort_unless(
            $user->canManageOthers() || $meeting->owner_id == $user->id || $meeting->created_by == $user->id,
            403
        );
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
            body: $meeting->starts_at->format('Y-m-d H:i').($meeting->location ? ' · '.$meeting->location : ''),
            url: '/calendar',
            extra: ['action' => $action, 'actor' => $actor->name],
        ));
    }
}
