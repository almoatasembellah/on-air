<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Shared phone directory. Filled automatically from calls, by hand, or from an Excel sheet. */
class Contact extends Model
{
    protected $fillable = ['name', 'phone', 'phone_key', 'company', 'notes', 'created_by', 'last_call_at'];

    protected function casts(): array
    {
        return ['last_call_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        static::saving(fn (Contact $c) => $c->phone_key = self::key($c->phone));
    }

    /** Digits only, so "010 1234-5678" and "01012345678" are the same number. */
    public static function key(?string $phone): string
    {
        return preg_replace('/\D+/', '', (string) $phone);
    }

    public static function findByPhone(?string $phone): ?self
    {
        $key = self::key($phone);

        return $key === '' ? null : self::where('phone_key', $key)->first();
    }

    /**
     * Save a number from a call: new numbers are added, known numbers get the latest name/company
     * (only filling what was empty, so a cleaned-up directory entry is never overwritten).
     */
    public static function remember(string $name, string $phone, ?string $company, ?int $userId, $calledAt = null): self
    {
        $at = $calledAt ? Carbon::parse($calledAt) : now();
        $contact = self::findByPhone($phone);
        if (! $contact) {
            return self::create([
                'name' => $name, 'phone' => trim($phone), 'company' => $company,
                'created_by' => $userId, 'last_call_at' => $at,
            ]);
        }
        $contact->fill([
            'company' => $contact->company ?: $company,
            'last_call_at' => $contact->last_call_at && $contact->last_call_at->gt($at) ? $contact->last_call_at : $at,
        ])->save();

        return $contact;
    }

    public function calls(): HasMany
    {
        return $this->hasMany(Call::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function toCard(): array
    {
        return [
            ...$this->only(['id', 'name', 'phone', 'company', 'notes']),
            'last_call_at' => $this->last_call_at?->toIso8601String(),
        ];
    }
}
