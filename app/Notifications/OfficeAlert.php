<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\BroadcastMessage;
use Illuminate\Notifications\Notification;

/**
 * One notification class for every in-app alert.
 * type: meeting | call | announcement | help | help_ack | task | report
 * level: info | important | urgent
 */
class OfficeAlert extends Notification
{
    public function __construct(
        public string $type,
        public string $title,
        public string $body = '',
        public string $level = 'info',
        public ?string $url = null,
        public array $extra = [],
    ) {}

    public function via(object $notifiable): array
    {
        return ['database', 'broadcast'];
    }

    public function toArray(object $notifiable): array
    {
        return [
            'type' => $this->type,
            'title' => $this->title,
            'body' => $this->body,
            'level' => $this->level,
            'url' => $this->url,
            ...$this->extra,
        ];
    }

    /** Laravel puts this in the broadcast payload's "type" key (instead of the class name). */
    public function broadcastType(): string
    {
        return $this->type;
    }

    public function toBroadcast(object $notifiable): BroadcastMessage
    {
        return new BroadcastMessage($this->toArray($notifiable));
    }
}
