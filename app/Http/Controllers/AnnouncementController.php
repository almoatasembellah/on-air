<?php

namespace App\Http\Controllers;

use App\Models\Announcement;
use App\Models\User;
use App\Notifications\OfficeAlert;
use App\Support\Realtime;
use Illuminate\Http\Request;
use Inertia\Inertia;

class AnnouncementController extends Controller
{
    public function index(Request $request)
    {
        $me = $request->user();

        $items = Announcement::with(['sender', 'recipient'])->visibleTo($me->id)->latest()->paginate(12)
            ->through(fn (Announcement $a) => [
                ...$a->only(['id', 'title', 'body', 'level', 'sender_id']),
                'sender' => $a->sender?->name,
                'recipient' => $a->recipient?->name,
                'is_broadcast' => $a->recipient_id === null,
                'created_at' => $a->created_at->toIso8601String(),
            ]);

        return Inertia::render('Announcements', ['items' => $items]);
    }

    public function store(Request $request)
    {
        $me = $request->user();
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'body' => ['required', 'string', 'max:3000'],
            'level' => ['required', 'in:info,important,urgent'],
            'audience' => ['required', 'in:all,user'],
            'recipient_id' => ['required_if:audience,user', 'nullable', 'exists:users,id'],
        ]);

        // Only admin/secretary can broadcast to the whole office.
        abort_if($data['audience'] === 'all' && ! $me->canManageOthers(), 403);

        $announcement = Announcement::create([
            'sender_id' => $me->id,
            'recipient_id' => $data['audience'] === 'user' ? $data['recipient_id'] : null,
            'title' => $data['title'],
            'body' => $data['body'],
            'level' => $data['level'],
        ]);

        $recipients = $announcement->recipient_id
            ? User::whereKey($announcement->recipient_id)->get()
            : User::where('is_active', true)->whereKeyNot($me->id)->get();

        Realtime::notify($recipients, new OfficeAlert(
            type: 'announcement',
            title: $announcement->title,
            body: $announcement->body,
            level: $announcement->level,
            url: '/announcements',
            extra: ['actor' => $me->name, 'broadcast' => $announcement->recipient_id === null],
        ));

        return back()->with('success', 'announcement.sent');
    }

    public function destroy(Request $request, Announcement $announcement)
    {
        abort_unless($request->user()->isAdmin() || $announcement->sender_id == $request->user()->id, 403);
        $announcement->delete();

        return back()->with('success', 'announcement.deleted');
    }
}
