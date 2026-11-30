<?php

namespace App\Support;

use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use NotificationChannels\WebPush\WebPushChannel;
use Throwable;

/**
 * Sends notifications / broadcasts without letting a stopped WebSocket server
 * break the request. The database copy is always stored first, so nothing is lost:
 * users still see it in the bell on their next page load.
 */
class Realtime
{
    public static function notify($users, $notification): void
    {
        foreach (collect($users instanceof \Illuminate\Database\Eloquent\Model ? [$users] : $users) as $user) {
            $copy = clone $notification;
            $copy->id = (string) Str::uuid();   // same id for the stored row and the live push

            $user->notifyNow($copy, ['database']);

            try {
                $user->notifyNow($copy, ['broadcast']);
            } catch (Throwable $e) {
                Log::warning('Realtime push failed: '.$e->getMessage());
            }

            // Phone / desktop notification for devices that turned it on (works with the app closed).
            if (method_exists($copy, 'toWebPush') && $user->pushSubscriptions()->exists()) {
                try {
                    $user->notifyNow($copy, [WebPushChannel::class]);
                } catch (Throwable $e) {
                    Log::warning('Web push failed: '.$e->getMessage());
                }
            }
        }
    }

    public static function broadcast($event): void
    {
        try {
            broadcast($event)->toOthers();
        } catch (Throwable $e) {
            Log::warning('Realtime broadcast failed: '.$e->getMessage());
        }
    }
}
