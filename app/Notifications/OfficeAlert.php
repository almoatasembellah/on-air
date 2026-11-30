<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\BroadcastMessage;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * One notification class for every in-app alert.
 * type: meeting | call | announcement | help | help_ack | task | task_done | report | reminder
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

    /** Phone / desktop push, in the recipient's own language. Read by the service worker (public/sw.js). */
    public function toWebPush(object $notifiable, $notification = null): WebPushMessage
    {
        [$title, $body] = $this->pushText($notifiable->locale ?? 'ar');

        return (new WebPushMessage)
            ->title($title)
            ->body($body)
            ->data([
                'type' => $this->type,
                'title' => $title,
                'body' => $body,
                'url' => $this->url ?? '/',
                'tag' => $this->type.'-'.($this->extra['meeting_id'] ?? $this->extra['help_id'] ?? $this->id),
                'lang' => $notifiable->locale ?? 'ar',
                'dir' => ($notifiable->locale ?? 'ar') === 'ar' ? 'rtl' : 'ltr',
            ])
            ->options(['TTL' => $this->type === 'help' ? 900 : 3600, 'urgency' => $this->level === 'info' ? 'normal' : 'high']);
    }

    /** @return array{0: string, 1: string} */
    private function pushText(string $locale): array
    {
        $actor = $this->extra['actor'] ?? $this->title;
        $t = fn (string $key, array $replace = []) => __("push.{$key}", $replace, $locale);

        return match ($this->type) {
            'meeting' => [$t('meeting_'.($this->extra['action'] ?? 'created'), ['actor' => $actor]), trim("{$this->title} — {$this->body}", ' —')],
            'call' => [$t('call', ['actor' => $actor]), trim("{$this->title} — {$this->body}", ' —')],
            'announcement' => [$t('announcement', ['actor' => $actor]), $this->title],
            'help' => [$t('help', ['actor' => $actor]), implode(' — ', array_filter([
                $this->extra['meeting'] ?? null, $this->extra['location'] ?? null, $this->body ?: $t('help_body'),
            ]))],
            'help_ack' => [$t('help_ack', ['actor' => $actor]), ''],
            'task' => [$t('task', ['actor' => $actor]), trim("{$this->title} — {$this->body}", ' —')],
            'task_done' => [$t(! empty($this->extra['late']) ? 'task_done_late' : 'task_done', ['actor' => $actor]), $this->title],
            'report' => [$t('report'), $t('report_body', $this->extra)],
            'reminder' => [
                $t($locale === 'ar' && ($this->extra['minutes'] ?? 0) >= 3 && $this->extra['minutes'] <= 10 ? 'reminder_few' : 'reminder', ['minutes' => $this->extra['minutes'] ?? '']),
                implode(' — ', array_filter([$this->title, $this->extra['time'] ?? null, $this->body])),
            ],
            default => [$this->title, $this->body],
        };
    }
}
