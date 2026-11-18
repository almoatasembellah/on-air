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
        'all_day', 'color', 'owner_id', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'all_day' => 'boolean',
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

    /** Meetings a user owns or attends. */
    public function scopeInvolving(Builder $query, int $userId): Builder
    {
        return $query->where(fn ($q) => $q->where('owner_id', $userId)
            ->orWhereHas('attendees', fn ($a) => $a->where('users.id', $userId)));
    }

    public function scopeBetween(Builder $query, $from, $to): Builder
    {
        return $query->where('starts_at', '<', $to)->where('ends_at', '>', $from);
    }

    public function toEvent(): array
    {
        return [
            'id' => (string) $this->id,
            'title' => $this->title,
            'start' => $this->starts_at->format('Y-m-d\TH:i:s'),
            'end' => $this->ends_at->format('Y-m-d\TH:i:s'),
            'allDay' => $this->all_day,
            'classNames' => ['ev-'.$this->color],
            'extendedProps' => [
                'description' => $this->description,
                'location' => $this->location,
                'color' => $this->color,
                'owner' => $this->owner?->only(['id', 'name']),
                'creator' => $this->creator?->only(['id', 'name']),
                'attendees' => $this->attendees->map->only(['id', 'name'])->values(),
            ],
        ];
    }
}
