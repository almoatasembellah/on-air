<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One row of the board register. `type` is the BoardCategory key (decision / memo / loan / added ones). */
class BoardItem extends Model
{
    protected $fillable = ['serial', 'type', 'subtype', 'subject', 'delivered_at', 'received_at', 'number', 'notes', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return ['delivered_at' => 'date', 'received_at' => 'date', 'serial' => 'integer'];
    }

    protected static function booted(): void
    {
        static::creating(function (BoardItem $item) {
            $item->serial ??= (int) self::max('serial') + 1;
        });
        static::saving(function (BoardItem $item) {
            $item->search = self::searchText($item->getAttributes());
        });
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** Search text + filters shared by the page and the Excel export. */
    public function scopeFiltered(Builder $query, array $f): Builder
    {
        $words = self::words((string) ($f['q'] ?? ''));

        return $query
            // Every word must appear somewhere (any order, any field): "ندب الطيار" finds "الطيار ... ندب".
            ->when($words, fn ($w) => $w->where(function ($s) use ($words) {
                $s->where(function ($all) use ($words) {
                    foreach ($words as $word) {
                        $all->where('search', 'like', '%'.self::escapeLike(self::stem($word)).'%');
                    }
                });
                if (count($words) === 1 && ctype_digit($words[0])) {
                    $s->orWhere('serial', (int) $words[0]);
                }
            }))
            ->when($f['type'] ?? null, fn ($w, $t) => $w->where('type', $t))
            ->when($f['from'] ?? null, fn ($w, $d) => $w->whereDate('received_at', '>=', $d))
            ->when($f['to'] ?? null, fn ($w, $d) => $w->whereDate('received_at', '<=', $d));
    }

    /**
     * Closest results first: a word at the very start of the text scores best, then a word that starts a word
     * (typing "ند" ranks "ندب ..." above "سند"), then a match inside a word. An exact "#" number comes first.
     */
    public function scopeRanked(Builder $query, string $q): Builder
    {
        $words = self::words($q);
        if (! $words) {
            return $query;
        }
        $parts = [];
        $bindings = [];
        foreach ($words as $word) {
            $e = self::escapeLike($word);
            $parts[] = "(CASE WHEN search LIKE ? THEN 0 WHEN search LIKE ? THEN 1 ELSE 3 END)";
            array_push($bindings, $e.'%', '% '.$e.'%');
        }
        if (count($words) === 1 && ctype_digit($words[0])) {
            $query->orderByRaw('serial = ? DESC', [(int) $words[0]]);
        }

        return $query->orderByRaw(implode(' + ', $parts), $bindings);
    }

    /** The search text as plain words (max 8, duplicates removed). */
    public static function words(string $q): array
    {
        $q = self::plain($q);

        return $q === '' ? [] : array_slice(array_values(array_unique(explode(' ', $q))), 0, 8);
    }

    /** "السلطه" also finds "للسلطه" / "بالسلطه": drop a leading "ال" when enough of the word is left. */
    private static function stem(string $word): string
    {
        return mb_strlen($word) > 4 && str_starts_with($word, 'ال') ? mb_substr($word, 2) : $word;
    }

    private static function escapeLike(string $s): string
    {
        return addcslashes($s, '%_\\');
    }

    /**
     * "مذكرة قيادات" / "قرار" / "رقابة" from an old sheet → [type, subtype].
     * Matches the start of the text against every category name (the longest first, so a category the
     * Super admin added, like "مذكرة ندب", wins over "مذكرة"). Anything unknown becomes a memo, and the
     * text is kept as the sub-type.
     */
    public static function splitCategory(string $text): array
    {
        $text = trim(preg_replace('/\s+/u', ' ', $text));
        $norm = self::normalize($text).' ';
        $fallback = in_array('memo', BoardCategory::keys(), true) ? 'memo' : (BoardCategory::keys()[0] ?? 'memo');
        if ($text === '') {
            return [$fallback, null];
        }

        $words = [];
        foreach (BoardCategory::ordered() as $c) {
            foreach (array_filter([$c->name, $c->name_en]) as $name) {
                $words[] = [self::normalize($name), $c->key];
            }
        }
        // Plurals / old spellings of the three original categories.
        foreach ([['قرارات', 'decision'], ['مذكرات', 'memo']] as $w) {
            if (in_array($w[1], BoardCategory::keys(), true)) {
                $words[] = [self::normalize($w[0]), $w[1]];
            }
        }
        usort($words, fn ($a, $b) => mb_strlen($b[0]) <=> mb_strlen($a[0]));

        foreach ($words as [$w, $key]) {
            if ($w !== '' && str_starts_with($norm, $w.' ')) {
                $rest = trim(mb_substr($text, mb_strlen($w)));

                return [$key, $rest !== '' ? mb_substr($rest, 0, 100) : null];
            }
        }

        return [$fallback, mb_substr($text, 0, 100)];
    }

    /**
     * One "plain" spelling for Arabic search, so every way of typing a word matches:
     * أ إ آ ٱ → ا، ة → ه، ى / ئ → ي، ؤ → و، no tashkeel or tatweel (ـ), ٠١٢ → 012, lower case, single spaces.
     */
    public static function plain(string $s): string
    {
        $s = preg_replace('/[\x{064B}-\x{065F}\x{0670}\x{0640}]/u', '', $s);
        $s = strtr($s, [
            'أ' => 'ا', 'إ' => 'ا', 'آ' => 'ا', 'ٱ' => 'ا', 'ة' => 'ه', 'ى' => 'ي', 'ئ' => 'ي', 'ؤ' => 'و',
            '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
            '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
        ]);

        return trim(preg_replace('/\s+/u', ' ', mb_strtolower($s)));
    }

    /** The text the search looks in (stored in the "search" column on every save). */
    public static function searchText(array $row): string
    {
        return self::plain(implode(' ', array_filter([$row['subject'] ?? '', $row['subtype'] ?? '', $row['number'] ?? '', $row['notes'] ?? ''])));
    }

    /** Same length as the input (one character for one), so positions still match the original text. */
    public static function normalize(string $s): string
    {
        $s = mb_strtolower(trim(preg_replace('/\s+/u', ' ', $s)));

        return preg_replace('/ه(?= |$)/u', 'ة', str_replace(['إ', 'أ', 'آ', 'ى'], ['ا', 'ا', 'ا', 'ي'], $s));
    }

    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'serial' => $this->serial,
            'type' => $this->type,
            'subtype' => $this->subtype,
            'subject' => $this->subject,
            'delivered_at' => $this->delivered_at?->toDateString(),
            'received_at' => $this->received_at?->toDateString(),
            'number' => $this->number,
            'notes' => $this->notes,
        ];
    }
}
