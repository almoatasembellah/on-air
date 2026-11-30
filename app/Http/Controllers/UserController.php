<?php

namespace App\Http\Controllers;

use App\Models\Role;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;

/** Account management. Permissions: users.view / create / edit / delete. */
class UserController extends Controller
{
    public function index(Request $request)
    {
        $me = $request->user();

        return Inertia::render('Users', [
            'users' => User::with(['defaultHelper', 'role'])->orderBy('name')->get()->map(fn (User $u) => [
                ...$u->only(['id', 'name', 'email', 'role_id', 'job_title', 'phone', 'status', 'is_active', 'default_helper_id']),
                'permissions' => (object) ($u->permissions ?? []),
                'extra_count' => count($u->permissions ?? []),
                'role' => $u->role?->slug,
                'role_name' => $u->role?->name,
                'role_color' => $u->role?->color,
                'helper' => $u->defaultHelper?->name,
                'created_at' => $u->created_at->toDateString(),
            ]),
            'roles' => Role::orderBy('id')->get()->map(fn (Role $r) => [
                ...$r->only(['id', 'name', 'slug', 'color', 'is_system']),
                'permissions' => $r->levels(),
            ]),
            'matrix' => config('permissions.matrix'),
            'can' => [
                // Personal permissions can give access, so only people who manage roles may set them.
                'permissions' => $me->mayAll('roles.manage'),
                'create' => $me->mayAll('users.create'),
                'edit' => $me->mayAll('users.edit'),
                'delete' => $me->mayAll('users.delete'),
            ],
        ]);
    }

    public function store(Request $request)
    {
        abort_unless($request->user()->mayAll('users.create'), 403);
        $data = $request->validate($this->rules());
        $data['permissions'] = $this->overrides($request, $data['role_id']);
        User::create($data);

        return back()->with('success', 'user.saved');
    }

    public function update(Request $request, User $user)
    {
        abort_unless($request->user()->mayAll('users.edit'), 403);
        $data = $request->validate($this->rules($user));
        if (empty($data['password'])) {
            unset($data['password']);
        }
        // Never let someone lock themselves out (or raise their own access).
        if ($user->is($request->user())) {
            unset($data['role_id']);
            $data['is_active'] = true;
        } elseif ($request->user()->mayAll('roles.manage') && $request->has('permissions')) {
            $data['permissions'] = $this->overrides($request, $data['role_id'] ?? $user->role_id);
        }

        // At least one active Super admin must always remain.
        $stillAdmin = Role::find($data['role_id'] ?? $user->role_id)?->is_system && ($data['is_active'] ?? $user->is_active);
        if ($user->isSuperAdmin() && $user->is_active && ! $stillAdmin && $this->activeAdmins() <= 1) {
            return back()->with('error', 'user.lastAdmin');
        }
        $user->update($data);

        return back()->with('success', 'user.updated');
    }

    public function destroy(Request $request, User $user)
    {
        abort_unless($request->user()->mayAll('users.delete'), 403);
        abort_if($user->is($request->user()), 422);
        if ($user->isSuperAdmin() && $user->is_active && $this->activeAdmins() <= 1) {
            return back()->with('error', 'user.lastAdmin');
        }
        $user->update(['is_active' => false]);

        return back()->with('success', 'user.deactivated');
    }

    private function activeAdmins(): int
    {
        return User::where('is_active', true)->whereHas('role', fn ($r) => $r->where('is_system', true))->count();
    }

    /**
     * Personal permissions from the form: only keys that differ from the role are kept,
     * so a later change to the role still reaches this person for everything else.
     */
    private function overrides(Request $request, $roleId): ?array
    {
        if (! $request->user()->mayAll('roles.manage')) {
            return null;
        }
        $role = Role::find($roleId);
        if (! $role || $role->is_system) {
            return null;
        }
        $rules = [];
        foreach (config('permissions.matrix') as $module => $actions) {
            foreach ($actions as $action => $levels) {
                $rules["permissions.{$module}.{$action}"] = ['nullable', Rule::in($levels)];
            }
        }
        $data = $request->validate($rules);

        $out = [];
        foreach (Role::keys() as $key) {
            $level = data_get($data, "permissions.{$key}");
            if ($level !== null && $level !== $role->level($key)) {
                $out[$key] = $level;
            }
        }

        return $out ?: null;
    }

    private function rules(?User $user = null): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users')->ignore($user)],
            'password' => [$user ? 'nullable' : 'required', Password::min(8)],
            'role_id' => ['required', 'exists:roles,id'],
            'job_title' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'default_helper_id' => ['nullable', 'exists:users,id'],
            'is_active' => ['boolean'],
        ];
    }
}
