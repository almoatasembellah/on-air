<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Task extends Model
{
    protected $fillable = ['user_id', 'created_by', 'title', 'due_date', 'priority', 'done'];

    protected function casts(): array
    {
        return ['due_date' => 'date:Y-m-d', 'done' => 'boolean'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
