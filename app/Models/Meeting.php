<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Meeting extends Model
{
    protected $fillable = [
        'title', 'description', 'location', 'starts_at', 'ends_at',
        'all_day', 'color', 'remind_minutes', 'owner_id', 'created_by',
    ];

    /** Reminder choices offered in the meeting form (minutes before the start). */
    public const REMIND_OPTIONS = [5, 10, 15, 30, 60];

    protected static function booted(): void
    {
        // A new time or a new reminder choice means the reminder should go out again.
        static::saving(function (Meeting $meeting) {
            if ($meeting->exists && $meeting->isDirty(['starts_at', 'remind_minutes', 'all_day'])) {
                $meeting->reminded_at = null;
            }
            // A new start time means people should be switched to Busy again at that time.
            // Moved to a new time → it is not done any more, and switches people to Busy again then.
            if ($meeting->exists && $meeting->isDirty('starts_at')) {
                $meeting->status_applied_at = null;
                $meeting->ends_at = null;
            }
        });
    }

    protected function casts(): array
    {
        return [
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'all_day' => 'boolean',
            'remind_minutes' => 'integer',
            'reminded_at' => 'datetime',
            'status_applied_at' => 'datetime',
        ];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function attendees(): BelongsToMany
    {
        return $this->belongsToMany(User::class);
    }

    /** People in the meeting, whoever booked it, and anyone who may edit it can mark it done. */
    public function canFinish(User $user): bool
    {
        return $user->id === $this->owner_id
            || $user->id === $this->created_by
            || $this->attendees->contains('id', $user->id)
            || $user->mayOn('meetings.edit', [$this->owner_id, $this->created_by]);
    }

    /** Meetings a user owns or attends. */
    public function scopeInvolving(Builder $query, int $userId): Builder
    {
        return $query->where(fn ($q) => $q->where('owner_id', $userId)
            ->orWhereHas('attendees', fn ($a) => $a->where('users.id', $userId)));
    }

    /** Meetings that start in this window (meetings only have a start time; nobody knows when they end). */
    public function scopeBetween(Builder $query, $from, $to): Builder
    {
        return $query->where('starts_at', '>=', $from)->where('starts_at', '<=', $to);
    }

    /** Card shape for the meetings pages. */
    public function toEvent(?User $viewer = null): array
    {
        return [
            'id' => (string) $this->id,
            'title' => $this->title,
            'start' => $this->starts_at->format('Y-m-d\TH:i:s'),
            'color' => $this->color,
            'extendedProps' => [
                'description' => $this->description,
                'location' => $this->location,
                'color' => $this->color,
                'remind_minutes' => $this->remind_minutes,
                'owner' => $this->owner?->only(['id', 'name']),
                'creator' => $this->creator?->only(['id', 'name']),
                'attendees' => $this->attendees->map->only(['id', 'name'])->values(),
            ],
            'can_edit' => $viewer ? $viewer->mayOn('meetings.edit', [$this->owner_id, $this->created_by]) : false,
            // Started and not marked done yet → shows the "Meeting done" button to people in it.
            'live' => ! $this->ends_at && ! $this->all_day && $this->starts_at->isPast(),
            'ended_at' => $this->ends_at?->format('Y-m-d\TH:i:s'),
            'can_finish' => $viewer ? $this->canFinish($viewer) : false,
        ];
    }
}
