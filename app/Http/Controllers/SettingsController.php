<?php

namespace App\Http\Controllers;

use App\Models\BoardCategory;
use App\Models\BoardItem;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;

class SettingsController extends Controller
{
    public function edit(Request $request)
    {
        // Super admin only: the board register categories (قرار، مذكرة، إعارة ...).
        $counts = $request->user()->isSuperAdmin() ? BoardItem::selectRaw('type, count(*) as n')->groupBy('type')->pluck('n', 'type') : null;

        return Inertia::render('Settings', [
            'boardCategories' => $counts === null ? null
                : BoardCategory::ordered()->map(fn ($c) => $c->toCard((int) ($counts[$c->key] ?? 0)))->values(),
            'categoryColors' => BoardCategory::COLORS,
            // For the "N old items have this sub-type" hint while typing a category name.
            'subtypeGroups' => $counts === null ? null : BoardItem::whereNotNull('subtype')
                ->selectRaw('type, subtype, count(*) as n')->groupBy('type', 'subtype')->get()
                ->map(fn ($g) => ['type' => $g->type, 'subtype' => $g->subtype, 'n' => (int) $g->n])->values(),
        ]);
    }

    public function update(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'job_title' => ['nullable', 'string', 'max:255'],
            'locale' => ['required', 'in:ar,en'],
            'default_helper_id' => ['nullable', Rule::exists('users', 'id')->where('is_active', true), Rule::notIn([$user->id])],
        ]);
        $user->update($data);
        $request->session()->put('locale', $data['locale']);

        return back()->with('success', 'settings.saved');
    }

    public function password(Request $request)
    {
        $data = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', 'confirmed', Password::min(8)],
        ]);
        $request->user()->update(['password' => $data['password']]);

        return back()->with('success', 'settings.password');
    }
}
