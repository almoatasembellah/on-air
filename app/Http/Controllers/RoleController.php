<?php

namespace App\Http\Controllers;

use App\Models\Role;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** Create roles and choose what each role can do. Permission: roles.manage. */
class RoleController extends Controller
{
    public function index()
    {
        return Inertia::render('Roles', [
            'roles' => Role::withCount('users')->orderBy('id')->get()->map(fn (Role $r) => [
                ...$r->only(['id', 'name', 'slug', 'description', 'color', 'is_system', 'users_count']),
                'permissions' => $r->levels(),
            ]),
            'matrix' => config('permissions.matrix'),
        ]);
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);

        $slug = Str::slug($data['name']) ?: 'role';
        $base = $slug;
        for ($i = 2; Role::where('slug', $slug)->exists(); $i++) {
            $slug = "{$base}-{$i}";
        }

        Role::create([...$data, 'slug' => $slug, 'is_system' => false]);

        return back()->with('success', 'role.saved');
    }

    public function update(Request $request, Role $role)
    {
        $data = $this->validated($request, $role);

        // The system admin role keeps full access; only its name/description/color can change.
        if ($role->is_system) {
            unset($data['permissions']);
        }
        $role->update($data);

        return back()->with('success', 'role.updated');
    }

    public function destroy(Role $role)
    {
        abort_if($role->is_system, 422);

        if ($role->users()->exists()) {
            return back()->with('error', 'role.inUse');
        }

        $role->delete();

        return back()->with('success', 'role.deleted');
    }

    private function validated(Request $request, ?Role $role = null): array
    {
        $rules = [
            'name' => ['required', 'string', 'max:60', Rule::unique('roles', 'name')->ignore($role)],
            'description' => ['nullable', 'string', 'max:255'],
            'color' => ['required', 'in:mint,sky,violet,amber,rose,teal'],
            'permissions' => ['array'],
        ];
        // Each key must be a real permission and use a level allowed for it.
        foreach (config('permissions.matrix') as $module => $actions) {
            foreach ($actions as $action => $levels) {
                $rules["permissions.{$module}.{$action}"] = ['nullable', Rule::in($levels)];
            }
        }

        $data = $request->validate($rules);

        // Nested input (permissions[meetings][view]) → flat "meetings.view" map with every key present.
        $flat = [];
        foreach (Role::keys() as $key) {
            $flat[$key] = data_get($data, "permissions.{$key}") ?? 'none';
        }
        $data['permissions'] = $flat;

        return $data;
    }
}
