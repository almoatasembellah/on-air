<?php

namespace App\Http\Middleware;

use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    public function share(Request $request): array
    {
        $user = $request->user();

        return [
            ...parent::share($request),
            'locale' => app()->getLocale(),
            'auth' => [
                'user' => $user ? [
                    ...$user->toCard(),
                    'email' => $user->email,
                    'phone' => $user->phone,
                    'locale' => $user->locale,
                    'default_helper_id' => $user->default_helper_id,
                    // Permission levels (none | own | all) for every key, e.g. perms['calls.view'].
                    'perms' => $user->levels(),
                ] : null,
            ],
            // Everyone in the office: used by status board, pickers and Help.
            'team' => fn () => $user
                ? User::where('is_active', true)->orderBy('name')->get()->map->toCard()
                : [],
            'unread' => fn () => $user ? $user->unreadNotifications()->count() : 0,
            // Help alerts that arrived while this person was offline (last 15 minutes) pop up on next load.
            'pendingHelp' => fn () => $user
                ? $user->unreadNotifications()->where('created_at', '>=', now()->subMinutes(15))->get()
                    ->filter(fn ($n) => ($n->data['type'] ?? null) === 'help')
                    ->map(fn ($n) => [...$n->data, 'notificationId' => $n->id])->values()
                : [],
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'import' => fn () => $request->session()->get('import'),
            ],
        ];
    }
}
