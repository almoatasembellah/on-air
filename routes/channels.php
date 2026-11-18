<?php

use Illuminate\Support\Facades\Broadcast;

// Private channel for each user's notifications.
Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (int) $user->id === (int) $id;
});

// Office-wide presence channel: who is online + live status changes.
Broadcast::channel('office', function ($user) {
    return $user->is_active ? $user->toCard() : false;
});
