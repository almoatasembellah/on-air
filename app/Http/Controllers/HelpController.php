<?php

namespace App\Http\Controllers;

use App\Models\HelpRequest;
use App\Models\User;
use App\Notifications\OfficeAlert;
use App\Support\Realtime;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** SEND HELP: ask a colleague to come and pull you out of a meeting. */
class HelpController extends Controller
{
    public function store(Request $request)
    {
        $me = $request->user();
        $data = $request->validate([
            'to_user_id' => ['required', Rule::exists('users', 'id')->where('is_active', true), Rule::notIn([$me->id])],
            'message' => ['nullable', 'string', 'max:255'],
        ]);

        $help = HelpRequest::create([...$data, 'from_user_id' => $me->id]);

        // Where am I? The meeting happening right now, if any, helps the helper find me.
        $current = $me->ownedMeetings()->where('starts_at', '<=', now())->where('ends_at', '>=', now())->first()
            ?? $me->meetings()->where('starts_at', '<=', now())->where('ends_at', '>=', now())->first();

        Realtime::notify(User::find($data['to_user_id']), new OfficeAlert(
            type: 'help',
            title: $me->name,
            body: $data['message'] ?? '',
            level: 'urgent',
            extra: [
                'help_id' => $help->id,
                'actor' => $me->name,
                'location' => $current?->location,
                'meeting' => $current?->title,
            ],
        ));

        return back()->with('success', 'help.sent');
    }

    public function acknowledge(Request $request, HelpRequest $help)
    {
        abort_unless($help->to_user_id == $request->user()->id, 403);

        if ($help->status === 'pending') {
            $help->update(['status' => 'acknowledged', 'acknowledged_at' => now()]);

            Realtime::notify($help->from, new OfficeAlert(
                type: 'help_ack',
                title: $request->user()->name,
                level: 'important',
                extra: ['help_id' => $help->id, 'actor' => $request->user()->name],
            ));
        }

        return back();
    }
}
