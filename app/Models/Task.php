<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Task extends Model
{
    protected $fillable = ['user_id', 'created_by', 'title', 'purpose', 'due_at', 'priority', 'done', 'completed_at'];

    /** Levels of importance, most important first. */
    public const LEVELS = ['urgent', 'high', 'normal', 'low'];

    protected static function booted(): void
    {
        // Ticking a task off stamps when it was finished; that is what puts it in that day's report.
        static::saving(function (Task $task) {
            if ($task->isDirty('done')) {
                $task->completed_at = $task->done ? now() : null;
            }
        });
    }

    protected function casts(): array
    {
        return ['due_at' => 'datetime', 'completed_at' => 'datetime', 'done' => 'boolean'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** Shape sent to the pages. */
    public function toCard(?User $viewer = null): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'purpose' => $this->purpose,
            'priority' => $this->priority,
            'done' => $this->done,
            'due_at' => $this->due_at?->format('Y-m-d\TH:i'),
            'completed_at' => $this->completed_at?->format('Y-m-d\TH:i'),
            'overdue' => ! $this->done && $this->due_at?->isPast(),
            'late' => $this->done && $this->completed_at && $this->due_at && $this->completed_at->gt($this->due_at),
            'user_id' => $this->user_id,
            'user' => $this->relationLoaded('user') ? $this->user?->name : null,
            'creator' => $this->relationLoaded('creator') ? $this->creator?->name : null,
            'created_by' => $this->created_by,
            'can_edit' => $viewer ? $viewer->mayOn('tasks.edit', [$this->user_id, $this->created_by]) : false,
            'can_delete' => $viewer ? $viewer->mayOn('tasks.delete', [$this->user_id, $this->created_by]) : false,
        ];
    }
}
