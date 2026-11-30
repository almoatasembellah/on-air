<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use NotificationChannels\WebPush\HasPushSubscriptions;

class User extends Authenticatable
{
    use HasFactory, HasPushSubscriptions, Notifiable;

    protected $fillable = [
        'name', 'email', 'password', 'role_id', 'permissions', 'job_title', 'phone',
        'status', 'status_message', 'auto_status_until', 'auto_meeting_id', 'locale', 'default_helper_id', 'is_active',
    ];

    protected $hidden = ['password', 'remember_token'];

    protected $with = ['role'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'permissions' => 'array',
            'auto_status_until' => 'datetime',
        ];
    }

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class);
    }

    /** Is this person a Super admin (the protected system role)? */
    public function isSuperAdmin(): bool
    {
        return (bool) $this->role?->is_system;
    }

    /**
     * Permission level for a key ("calls.view"): none | own | all.
     * Extra permissions set for this person override what their role gives.
     */
    public function level(string $key): string
    {
        if ($this->isSuperAdmin()) {
            return 'all';
        }
        $override = $this->permissions[$key] ?? null;

        return $override ?? $this->role?->level($key) ?? 'none';
    }

    /** Full key => level map (role + personal overrides), used by the UI. */
    public function levels(): array
    {
        return collect(Role::keys())->mapWithKeys(fn ($k) => [$k => $this->level($k)])->all();
    }

    /** Has at least "own" access. */
    public function may(string $key): bool
    {
        return $this->level($key) !== 'none';
    }

    /** Has "all" access (everyone's records / acting for others). */
    public function mayAll(string $key): bool
    {
        return $this->level($key) === 'all';
    }

    /**
     * May act on a record owned by any of $ownerIds?
     * "all" → yes; "own" → only if this user is one of the owners.
     */
    public function mayOn(string $key, array $ownerIds): bool
    {
        return match ($this->level($key)) {
            'all' => true,
            'own' => in_array($this->id, array_map('intval', array_filter($ownerIds)), true),
            default => false,
        };
    }

    public function defaultHelper(): BelongsTo
    {
        return $this->belongsTo(User::class, 'default_helper_id');
    }

    public function ownedMeetings(): HasMany
    {
        return $this->hasMany(Meeting::class, 'owner_id');
    }

    public function meetings(): BelongsToMany
    {
        return $this->belongsToMany(Meeting::class);
    }

    public function calls(): HasMany
    {
        return $this->hasMany(Call::class, 'for_user_id');
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class);
    }

    /** Lightweight public shape used across the UI. */
    public function toCard(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'job_title' => $this->job_title,
            'role' => $this->role?->slug,
            'role_name' => $this->role?->name,
            'status' => $this->status,
            'status_message' => $this->status_message,
            'auto_status' => $this->auto_status_until !== null,
            'auto_meeting_id' => $this->auto_meeting_id,
        ];
    }
}
