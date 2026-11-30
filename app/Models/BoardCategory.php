<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

/** A board register category (قرار / مذكرة / إعارة / ... added by the Super admin). */
class BoardCategory extends Model
{
    public const COLORS = ['violet', 'sky', 'amber', 'mint', 'rose', 'teal', 'slate'];

    protected $fillable = ['key', 'name', 'name_en', 'color', 'has_subtypes', 'sort'];

    protected function casts(): array
    {
        return ['has_subtypes' => 'boolean'];
    }

    protected static function booted(): void
    {
        static::creating(function (BoardCategory $c) {
            $c->key ??= 'c'.substr(bin2hex(random_bytes(4)), 0, 7);
            $c->sort ??= (int) self::max('sort') + 1;
        });
    }

    /** All categories in display order (a handful of rows, so no caching needed). */
    public static function ordered(): Collection
    {
        return self::orderBy('sort')->orderBy('id')->get();
    }

    public static function keys(): array
    {
        return self::ordered()->pluck('key')->all();
    }

    public static function labelOf(string $key): string
    {
        return self::ordered()->firstWhere('key', $key)?->name ?? $key;
    }

    /**
     * Old items that belong in a category called $name: their sub-type is that name ("رقابة"),
     * or their category + sub-type together is ("مذكرة" + "قيادات" = "مذكرة قيادات").
     * Returns [[type, subtype], ...] groups (skipping items already in $exceptKey).
     */
    public static function matchingGroups(string $name, ?string $exceptKey = null): array
    {
        $target = BoardItem::normalize($name);
        if ($target === '') {
            return [];
        }
        $names = self::ordered()->pluck('name', 'key');

        return BoardItem::whereNotNull('subtype')->when($exceptKey, fn ($q) => $q->where('type', '!=', $exceptKey))
            ->select('type', 'subtype')->distinct()->get()
            ->filter(fn ($g) => BoardItem::normalize($g->subtype) === $target
                || BoardItem::normalize(($names[$g->type] ?? '').' '.$g->subtype) === $target)
            ->map(fn ($g) => [$g->type, $g->subtype])->values()->all();
    }

    /** Move the matching old items into this category (their sub-type is now the category itself). */
    public function absorbMatching(): int
    {
        $moved = 0;
        foreach (self::matchingGroups($this->name, $this->key) as [$type, $subtype]) {
            $moved += BoardItem::where('type', $type)->where('subtype', $subtype)->update(['type' => $this->key, 'subtype' => null]);
        }

        return $moved;
    }

    public function items()
    {
        return $this->hasMany(BoardItem::class, 'type', 'key');
    }

    public function toCard(?int $count = null): array
    {
        return ['id' => $this->id, 'key' => $this->key, 'name' => $this->name, 'name_en' => $this->name_en, 'color' => $this->color, 'has_subtypes' => $this->has_subtypes]
            + ($count === null ? [] : ['count' => $count]);
    }
}
