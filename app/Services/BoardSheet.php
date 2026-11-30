<?php

namespace App\Services;

use App\Models\BoardCategory;
use App\Models\BoardItem;
use Carbon\Carbon;
use DateTimeInterface;
use Illuminate\Database\Eloquent\Builder;
use OpenSpout\Common\Entity\Cell;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Common\Entity\Style\Style;
use OpenSpout\Reader\XLSX\Reader;
use OpenSpout\Writer\AutoFilter;
use OpenSpout\Writer\XLSX\Entity\SheetView;
use OpenSpout\Writer\XLSX\Options;
use OpenSpout\Writer\XLSX\Writer;
use Throwable;

/**
 * Board register ⇄ Excel.
 *  - import(): reads the old "مجلس ادارة" sheet layout (or our own export) and adds the rows.
 *  - export(): writes the (filtered) register as an Arabic right-to-left .xlsx in the same column order.
 */
class BoardSheet
{
    public const MAX_ROWS = 10000;

    private const HEADERS = ['#', 'النوع', 'النوع الفرعي', 'الموضوع', 'تاريخ تسليم للامانة', 'تاريخ ورودها', 'رقم القرار/المذكرة', 'ملاحظات'];

    /** @return array{added:int, skipped:int[], skipped_count:int} */
    public function import(string $path, ?int $userId): array
    {
        $reader = new Reader;
        $reader->open($path);
        $added = 0;
        $skipped = [];
        $map = null;
        $line = 0;

        try {
            foreach ($reader->getSheetIterator() as $sheet) {
                foreach ($sheet->getRowIterator() as $row) {
                    $line++;
                    $cells = array_map(fn (Cell $c) => $c->getValue(), $row->getCells());
                    if (! array_filter($cells, fn ($v) => $this->text($v) !== '')) {
                        continue;
                    }
                    if ($map === null) {
                        $map = $this->headerMap($cells);
                        if ($map === null) {
                            $skipped[] = $line;        // rows before the header row
                        }

                        continue;
                    }
                    if ($added + count($skipped) >= self::MAX_ROWS) {
                        break 2;
                    }

                    $get = fn (string $k) => isset($map[$k]) ? ($cells[$map[$k]] ?? null) : null;
                    $subject = mb_substr($this->text($get('subject')), 0, 5000);
                    if ($subject === '') {
                        // A numbered row with nothing else in it is an empty template line, not an error.
                        if ($this->text($get('category')) !== '' || $this->text($get('number')) !== '') {
                            $skipped[] = $line;
                        }

                        continue;
                    }

                    [$type, $subtype] = $this->category($this->text($get('category')), $this->text($get('subtype')));
                    BoardItem::create([
                        'serial' => ctype_digit($s = $this->text($get('serial'))) ? (int) $s : null,
                        'type' => $type,
                        'subtype' => $subtype,
                        'subject' => $subject,
                        'delivered_at' => $this->date($get('delivered')),
                        'received_at' => $this->date($get('received')),
                        'number' => mb_substr($this->text($get('number')), 0, 100) ?: null,
                        'notes' => mb_substr($this->text($get('notes')), 0, 1000) ?: null,
                        'created_by' => $userId,
                    ]);
                    $added++;
                }
                break;                                  // first sheet only
            }
        } finally {
            $reader->close();
        }

        return ['added' => $added, 'skipped' => array_slice($skipped, 0, 30), 'skipped_count' => count($skipped), 'header' => $map !== null];
    }

    /** Writes the rows of $query to a temporary .xlsx and returns its path. */
    public function export(Builder $query): string
    {
        $path = tempnam(sys_get_temp_dir(), 'board').'.xlsx';
        $options = new Options;
        foreach ([[6, 1], [12, 2], [18, 3], [70, 4], [16, 5], [16, 6], [18, 7], [36, 8]] as [$w, $col]) {
            $options->setColumnWidth($w, $col);
        }
        $writer = new Writer($options);
        $writer->openToFile($path);
        $sheet = $writer->getCurrentSheet();
        $sheet->setName('مجلس الإدارة');
        $sheet->setSheetView((new SheetView)->setRightToLeft(true)->setFreezeRow(2));

        $head = (new Style)->setFontBold()->setFontColor('FFFFFF')->setBackgroundColor('1E3A8A')->setShouldWrapText();
        $writer->addRow(Row::fromValues(self::HEADERS, $head));

        $date = (new Style)->setFormat('dd/mm/yyyy');
        $wrap = (new Style)->setShouldWrapText();
        $count = 0;
        $labels = BoardCategory::ordered()->pluck('name', 'key')->all();
        $query->orderBy('serial')->orderBy('id')->chunk(500, function ($items) use ($writer, $date, $wrap, $labels, &$count) {
            foreach ($items as $i) {
                $writer->addRow(new Row([
                    Cell::fromValue($i->serial),
                    Cell::fromValue($labels[$i->type] ?? $i->type),
                    Cell::fromValue((string) $i->subtype),
                    Cell::fromValue($i->subject, $wrap),
                    $i->delivered_at ? Cell::fromValue($i->delivered_at->toDateTimeImmutable(), $date) : Cell::fromValue(''),
                    $i->received_at ? Cell::fromValue($i->received_at->toDateTimeImmutable(), $date) : Cell::fromValue(''),
                    ctype_digit((string) $i->number) && strlen($i->number) < 15 ? Cell::fromValue((int) $i->number) : Cell::fromValue((string) $i->number),
                    Cell::fromValue((string) $i->notes, $wrap),
                ]));
                $count++;
            }
        });
        $sheet->setAutoFilter(new AutoFilter(0, 1, 7, max(1, $count + 1)));
        $writer->close();

        return $path;
    }

    /**
     * Find the header row. Works with the old sheet, where "#" and the category column have no title
     * (they are the two columns before "الموضوعات"), and with our own export.
     */
    private function headerMap(array $cells): ?array
    {
        $aliases = [
            'serial' => ['#', 'م', 'مسلسل', 'serial', 'no'],
            'category' => ['النوع', 'الفئة', 'التصنيف', 'type', 'category'],
            'subtype' => ['النوع الفرعي', 'subtype'],
            'subject' => ['الموضوعات', 'الموضوع', 'subject'],
            'delivered' => ['تاريخ تسليم للامانة', 'تاريخ التسليم للامانة', 'تاريخ التسليم', 'delivered'],
            'received' => ['تاريخ ورودها', 'تاريخ الورود', 'received'],
            'number' => ['رقم القرار/المذكرة', 'رقم القرار / المذكرة', 'رقم القرار', 'الرقم', 'number'],
            'notes' => ['ملاحظات', 'notes'],
        ];
        $map = [];
        foreach ($cells as $i => $cell) {
            $v = mb_strtolower(trim(preg_replace('/\s+/u', ' ', str_replace(['أ', 'إ'], 'ا', $this->text($cell)))));
            foreach ($aliases as $field => $words) {
                $words = array_map(fn ($w) => str_replace(['أ', 'إ'], 'ا', $w), $words);
                if (! isset($map[$field]) && in_array($v, $words, true)) {
                    $map[$field] = $i;
                }
            }
        }
        if (! isset($map['subject'])) {
            return null;
        }
        if (! isset($map['category']) && $map['subject'] >= 1) {
            $map['category'] = $map['subject'] - 1;
        }
        if (! isset($map['serial']) && ($map['category'] ?? 0) >= 1) {
            $map['serial'] = $map['category'] - 1;
        }

        return $map;
    }

    private function category(string $category, string $subtype): array
    {
        [$type, $sub] = BoardItem::splitCategory($category);

        return [$type, $subtype !== '' ? mb_substr($subtype, 0, 100) : $sub];
    }

    private function text($v): string
    {
        if ($v instanceof DateTimeInterface) {
            return $v->format('Y-m-d');
        }
        if (is_float($v) && floor($v) == $v) {
            return number_format($v, 0, '', '');
        }

        return trim(preg_replace('/\s+/u', ' ', (string) $v));
    }

    private function date($v): ?string
    {
        if ($v instanceof DateTimeInterface) {
            return $v->format('Y-m-d');
        }
        $s = $this->text($v);
        if ($s === '') {
            return null;
        }
        if (is_numeric($s) && $s > 20000 && $s < 80000) {       // Excel serial date stored as a number
            return Carbon::create(1899, 12, 30)->addDays((int) $s)->toDateString();
        }
        foreach (['d/m/Y', 'd-m-Y', 'Y-m-d', 'd/m/y', 'Y/m/d'] as $f) {
            try {
                $d = Carbon::createFromFormat('!'.$f, $s);
                if ($d && $d->year >= 1990 && $d->year <= 2100) {
                    return $d->toDateString();
                }
            } catch (Throwable) {
            }
        }

        return null;
    }
}
