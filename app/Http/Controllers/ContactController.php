<?php

namespace App\Http\Controllers;

use App\Models\Contact;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Reader\CSV\Reader as CsvReader;
use OpenSpout\Reader\XLSX\Reader as XlsxReader;
use OpenSpout\Writer\XLSX\Writer as XlsxWriter;
use Throwable;

/**
 * Shared phone directory.
 * Permissions: contacts.view / create / edit / delete / import (everyone's directory, so none | all).
 */
class ContactController extends Controller
{
    private const MAX_ROWS = 5000;

    public function index(Request $request)
    {
        $me = $request->user();
        abort_unless($me->may('contacts.view'), 403);
        $q = trim((string) ($request->validate(['q' => ['nullable', 'string', 'max:100']])['q'] ?? ''));

        $contacts = $this->search($q)->paginate(18)->withQueryString()
            ->through(fn (Contact $c) => $c->toCard() + ['calls' => $c->calls_count ?? 0]);

        return Inertia::render('Contacts', [
            'contacts' => $contacts,
            'filters' => ['q' => $q],
            'total' => Contact::count(),
            'can' => [
                'create' => $me->may('contacts.create'),
                'edit' => $me->may('contacts.edit'),
                'delete' => $me->may('contacts.delete'),
                'import' => $me->may('contacts.import'),
                'call' => $me->may('calls.create'),
            ],
        ]);
    }

    /** Suggestions while typing a name or number in the call form. */
    public function lookup(Request $request)
    {
        abort_unless($request->user()->may('contacts.view'), 403);
        $q = trim((string) $request->validate(['q' => ['required', 'string', 'max:100']])['q']);

        return response()->json($this->search($q)->limit(6)->get()->map->toCard());
    }

    public function store(Request $request)
    {
        abort_unless($request->user()->may('contacts.create'), 403);
        Contact::create([...$this->validated($request), 'created_by' => $request->user()->id]);

        return back()->with('success', 'contact.saved');
    }

    public function update(Request $request, Contact $contact)
    {
        abort_unless($request->user()->may('contacts.edit'), 403);
        $contact->update($this->validated($request, $contact));

        return back()->with('success', 'contact.updated');
    }

    public function destroy(Request $request, Contact $contact)
    {
        abort_unless($request->user()->may('contacts.delete'), 403);
        $contact->delete();

        return back()->with('success', 'contact.deleted');
    }

    /** Import an Excel (.xlsx) or CSV sheet. Columns: Name, Phone, Company, Notes (header row optional). */
    public function import(Request $request)
    {
        $me = $request->user();
        abort_unless($me->may('contacts.import'), 403);
        $request->validate(['file' => ['required', 'file', 'max:5120', 'mimes:xlsx,csv,txt']]);

        $file = $request->file('file');
        $ext = strtolower($file->getClientOriginalExtension());
        $reader = $ext === 'xlsx' ? new XlsxReader : new CsvReader;

        $added = $updated = 0;
        $skipped = [];
        try {
            $reader->open($file->getRealPath());
            $map = null;
            $line = 0;
            foreach ($reader->getSheetIterator() as $sheet) {
                foreach ($sheet->getRowIterator() as $row) {
                    $line++;
                    $cells = array_map(fn ($v) => $this->cell($v), $row->toArray());
                    if (! array_filter($cells, fn ($v) => $v !== '')) {
                        continue;
                    }
                    if ($map === null) {
                        $map = $this->headerMap($cells);
                        if ($map !== false) {
                            continue;              // that was the header row
                        }
                        $map = ['name' => 0, 'phone' => 1, 'company' => 2, 'notes' => 3];
                    }
                    if ($added + $updated + count($skipped) >= self::MAX_ROWS) {
                        break 2;
                    }

                    $name = mb_substr($cells[$map['name']] ?? '', 0, 255);
                    $phone = $this->phone($cells[$map['phone']] ?? '');
                    if ($name === '' || ! preg_match('/^[0-9+\-\s()]{5,30}$/', $phone)) {
                        $skipped[] = $line;

                        continue;
                    }
                    $fields = array_filter([
                        'name' => $name,
                        'company' => mb_substr($cells[$map['company'] ?? -1] ?? '', 0, 255),
                        'notes' => mb_substr($cells[$map['notes'] ?? -1] ?? '', 0, 2000),
                    ], fn ($v) => $v !== '');

                    if ($contact = Contact::findByPhone($phone)) {
                        $contact->update($fields);
                        $updated++;
                    } else {
                        Contact::create([...$fields, 'phone' => $phone, 'created_by' => $me->id]);
                        $added++;
                    }
                }
                break;                                      // first sheet only
            }
        } catch (Throwable $e) {
            report($e);

            return back()->with('error', 'contact.importFailed');
        } finally {
            $reader->close();
        }

        return back()->with('import', ['added' => $added, 'updated' => $updated, 'skipped' => array_slice($skipped, 0, 30), 'skipped_count' => count($skipped)]);
    }

    /** A ready Excel file with the right columns, to fill in and import. */
    public function template(Request $request)
    {
        abort_unless($request->user()->may('contacts.import'), 403);
        $path = tempnam(sys_get_temp_dir(), 'contacts').'.xlsx';
        $writer = new XlsxWriter;
        $writer->openToFile($path);
        $writer->addRow(Row::fromValues(['Name', 'Phone', 'Company', 'Notes']));
        $writer->addRow(Row::fromValues(['Al-Mutasim Bellah', '01000000000', 'On Air', 'Example row, delete it']));
        $writer->close();

        return response()->download($path, 'contacts-template.xlsx')->deleteFileAfterSend();
    }

    private function search(string $q)
    {
        $query = Contact::query()->withCount('calls');
        if ($q !== '') {
            $digits = Contact::key($q);
            $query->where(fn ($w) => $w->where('name', 'like', "%{$q}%")
                ->orWhere('company', 'like', "%{$q}%")
                ->when(strlen($digits) >= 3, fn ($d) => $d->orWhere('phone_key', 'like', "%{$digits}%")));
        }

        return $query->orderByRaw('last_call_at IS NULL')->orderByDesc('last_call_at')->orderBy('name');
    }

    private function validated(Request $request, ?Contact $contact = null): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'max:30', 'regex:/^[0-9+\-\s()]{5,30}$/'],
            'company' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $request->merge(['phone_key' => Contact::key($data['phone'])])->validate([
            'phone_key' => [Rule::unique('contacts', 'phone_key')->ignore($contact)],
        ], ['phone_key.unique' => __('validation.unique', ['attribute' => 'phone'])]);

        return $data;
    }

    /** Header row → column positions, or false if this row is data. */
    private function headerMap(array $cells): array|false
    {
        $aliases = [
            'name' => ['name', 'full name', 'caller', 'الاسم', 'اسم'],
            'phone' => ['phone', 'mobile', 'number', 'phone number', 'tel', 'الرقم', 'رقم', 'التليفون', 'الموبايل', 'رقم التليفون', 'رقم الموبايل', 'الهاتف'],
            'company' => ['company', 'organization', 'الشركة', 'شركة', 'الجهة'],
            'notes' => ['notes', 'note', 'ملاحظات', 'ملاحظة'],
        ];
        $map = [];
        foreach ($cells as $i => $cell) {
            $v = mb_strtolower(trim($cell));
            foreach ($aliases as $field => $words) {
                if (! isset($map[$field]) && in_array($v, $words, true)) {
                    $map[$field] = $i;
                }
            }
        }

        return isset($map['name'], $map['phone']) ? $map : false;
    }

    private function cell($value): string
    {
        if ($value instanceof \DateTimeInterface) {
            return $value->format('Y-m-d');
        }
        if (is_float($value) && floor($value) == $value) {
            return number_format($value, 0, '', '');
        }

        return trim((string) $value);
    }

    /** Excel drops the leading 0 of numbers typed as numbers (01012345678 → 1012345678). Put it back. */
    private function phone(string $value): string
    {
        $value = trim($value);

        return preg_match('/^1\d{9}$/', $value) ? '0'.$value : $value;
    }
}
