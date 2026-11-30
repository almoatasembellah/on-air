<?php

namespace App\Http\Controllers;

use App\Models\BoardCategory;
use App\Models\BoardItem;
use App\Services\BoardSheet;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Throwable;

/**
 * Board register (مجلس الإدارة) — replaces the shared Excel sheet.
 * Permissions: board.view (also allows Export) / create / edit / delete / import.
 * Nobody has them by default except the Super admin; give them per person from the Users page.
 */
class BoardController extends Controller
{
    public function index(Request $request)
    {
        $me = $request->user();
        abort_unless($me->may('board.view'), 403);
        $filters = $this->filters($request);

        $items = BoardItem::filtered($filters)->ranked($filters['q'])
            ->orderByDesc('serial')->orderByDesc('id')
            ->paginate(25)->withQueryString()
            ->through(fn (BoardItem $i) => $i->toRow());

        return Inertia::render('Board', [
            'items' => $items,
            'filters' => $filters,
            'total' => BoardItem::count(),
            'counts' => BoardItem::selectRaw('type, count(*) as n')->groupBy('type')->pluck('n', 'type'),
            'categories' => BoardCategory::ordered()->map->toCard()->values(),
            'subtypes' => fn () => BoardItem::whereNotNull('subtype')->select('type', 'subtype')
                ->selectRaw('count(*) as n')->groupBy('type', 'subtype')->orderByDesc('n')->limit(200)->get()
                ->groupBy('type')->map(fn ($g) => $g->pluck('subtype')->values()),
            'can' => [
                'create' => $me->may('board.create'),
                'edit' => $me->may('board.edit'),
                'delete' => $me->may('board.delete'),
                'import' => $me->may('board.import'),
            ],
        ]);
    }

    public function store(Request $request)
    {
        abort_unless($request->user()->may('board.create'), 403);
        BoardItem::create([...$this->validated($request), 'created_by' => $request->user()->id]);

        return back()->with('success', 'board.saved');
    }

    public function update(Request $request, BoardItem $item)
    {
        abort_unless($request->user()->may('board.edit'), 403);
        $item->update([...$this->validated($request), 'updated_by' => $request->user()->id]);

        return back()->with('success', 'board.updated');
    }

    public function destroy(Request $request, BoardItem $item)
    {
        abort_unless($request->user()->may('board.delete'), 403);
        $item->delete();

        return back()->with('success', 'board.deleted');
    }

    /** The register as an Excel file, with the same search and filters as the page. */
    public function export(Request $request, BoardSheet $sheet)
    {
        abort_unless($request->user()->may('board.view'), 403);
        $path = $sheet->export(BoardItem::filtered($this->filters($request)));

        return response()->download($path, 'board-'.now()->format('Y-m-d').'.xlsx')->deleteFileAfterSend();
    }

    public function import(Request $request, BoardSheet $sheet)
    {
        $me = $request->user();
        abort_unless($me->may('board.import'), 403);
        $request->validate(['file' => ['required', 'file', 'max:10240', 'mimes:xlsx']]);

        try {
            $result = $sheet->import($request->file('file')->getRealPath(), $me->id);
        } catch (Throwable $e) {
            report($e);

            return back()->with('error', 'board.importFailed');
        }
        if (! $result['header']) {
            return back()->with('error', 'board.importNoHeader');
        }

        return back()->with('import', $result);
    }

    private function filters(Request $request): array
    {
        $f = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'type' => ['nullable', Rule::in(BoardCategory::keys())],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
        ]);

        return ['q' => trim((string) ($f['q'] ?? '')), 'type' => $f['type'] ?? '', 'from' => $f['from'] ?? '', 'to' => $f['to'] ?? ''];
    }

    private function validated(Request $request): array
    {
        $data = $request->validate([
            'type' => ['required', Rule::in(BoardCategory::keys())],
            'subtype' => ['nullable', 'string', 'max:100'],
            'subject' => ['required', 'string', 'max:5000'],
            'delivered_at' => ['nullable', 'date_format:Y-m-d'],
            'received_at' => ['nullable', 'date_format:Y-m-d'],
            'number' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $data = array_map(fn ($v) => is_string($v) ? (trim($v) === '' ? null : trim($v)) : $v, $data);
        // Categories without sub-types (قرار by default; the Super admin decides in Settings).
        if (BoardCategory::where('key', $data['type'])->value('has_subtypes') === false) {
            $data['subtype'] = null;
        }

        return $data;
    }
}
