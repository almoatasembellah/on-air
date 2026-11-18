<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    use HasFactory, Notifiable;

    protected $fillable = [
        'name', 'email', 'password', 'role', 'job_title', 'phone',
        'status', 'status_message', 'locale', 'default_helper_id', 'is_active',
    ];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
        ];
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    /** Admins and secretaries can manage calendars and calls for other users. */
    public function canManageOthers(): bool
    {
        return in_array($this->role, ['admin', 'secretary'], true);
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
            'role' => $this->role,
            'status' => $this->status,
            'status_message' => $this->status_message,
        ];
    }
}
