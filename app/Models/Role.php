<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Role extends Model
{
    protected $fillable = ['name', 'slug', 'description', 'color', 'permissions', 'is_system'];

    protected function casts(): array
    {
        return ['permissions' => 'array', 'is_system' => 'boolean'];
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    /** Every permission key from the matrix, e.g. "meetings.view". */
    public static function keys(): array
    {
        $keys = [];
        foreach (config('permissions.matrix') as $module => $actions) {
            foreach (array_keys($actions) as $action) {
                $keys[] = "{$module}.{$action}";
            }
        }

        return $keys;
    }

    /** Level for one key: none | own | all. The system admin role always has everything. */
    public function level(string $key): string
    {
        if ($this->is_system) {
            return 'all';
        }

        return $this->permissions[$key] ?? 'none';
    }

    /** Full map key => level, used by the UI. */
    public function levels(): array
    {
        return collect(self::keys())->mapWithKeys(fn ($k) => [$k => $this->level($k)])->all();
    }

    /** Expand a defaults entry ("*" = all) into a complete key => level map. */
    public static function expand(array|string $permissions): array
    {
        return collect(self::keys())->mapWithKeys(function ($key) use ($permissions) {
            if ($permissions === '*') {
                return [$key => 'all'];
            }

            return [$key => $permissions[$key] ?? 'none'];
        })->all();
    }
}
