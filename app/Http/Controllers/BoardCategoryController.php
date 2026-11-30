<?php

namespace App\Http\Controllers;

use App\Models\BoardCategory;
use App\Models\BoardItem;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Board register categories — managed by the Super admin from Settings.
 * A category that is in use can only be deleted by moving its items to another category.
 */
class BoardCategoryController extends Controller
{
    public function store(Request $request)
    {
        abort_unless($request->user()->isSuperAdmin(), 403);
        $category = BoardCategory::create($this->validated($request));

        return $this->afterSave($request, $category, 'boardCategory.saved');
    }

    public function update(Request $request, BoardCategory $category)
    {
        abort_unless($request->user()->isSuperAdmin(), 403);
        $category->update($this->validated($request, $category));

        return $this->afterSave($request, $category, 'boardCategory.updated');
    }

    public function destroy(Request $request, BoardCategory $category)
    {
        abort_unless($request->user()->isSuperAdmin(), 403);
        if (BoardCategory::count() <= 1) {
            return back()->with('error', 'boardCategory.last');
        }
        $used = BoardItem::where('type', $category->key)->count();
        $data = $request->validate([
            'move_to' => [$used ? 'required' : 'nullable', Rule::exists('board_categories', 'key')->whereNot('id', $category->id)],
        ], ['move_to.required' => __('validation.required', ['attribute' => 'category'])]);

        DB::transaction(function () use ($category, $data, $used) {
            if ($used) {
                BoardItem::where('type', $category->key)->update(['type' => $data['move_to']]);
            }
            $category->delete();
        });

        return back()->with('success', 'boardCategory.deleted');
    }

    /** "Move old items with this sub-type here" (checked by default in the form when there are some). */
    private function afterSave(Request $request, BoardCategory $category, string $message)
    {
        $moved = $request->boolean('move_matching') ? $category->absorbMatching() : 0;

        return back()->with('success', $moved ? 'boardCategory.moved' : $message);
    }

    private function validated(Request $request, ?BoardCategory $category = null): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:60', Rule::unique('board_categories', 'name')->ignore($category)],
            'name_en' => ['nullable', 'string', 'max:60'],
            'color' => ['required', Rule::in(BoardCategory::COLORS)],
            'has_subtypes' => ['boolean'],
        ]) + ['has_subtypes' => $request->boolean('has_subtypes', true)];
    }
}
