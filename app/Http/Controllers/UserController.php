<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;

/** Admin-only account management. */
class UserController extends Controller
{
    public function index()
    {
        return Inertia::render('Users', [
            'users' => User::with('defaultHelper')->orderBy('name')->get()->map(fn (User $u) => [
                ...$u->only(['id', 'name', 'email', 'role', 'job_title', 'phone', 'status', 'is_active', 'default_helper_id']),
                'helper' => $u->defaultHelper?->name,
                'created_at' => $u->created_at->toDateString(),
            ]),
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate($this->rules());
        User::create($data);

        return back()->with('success', 'user.saved');
    }

    public function update(Request $request, User $user)
    {
        $data = $request->validate($this->rules($user));
        if (empty($data['password'])) {
            unset($data['password']);
        }
        // Never let the admin lock themselves out.
        if ($user->is($request->user())) {
            $data['role'] = 'admin';
            $data['is_active'] = true;
        }
        $user->update($data);

        return back()->with('success', 'user.updated');
    }

    public function destroy(Request $request, User $user)
    {
        abort_if($user->is($request->user()), 422);
        $user->update(['is_active' => false]);

        return back()->with('success', 'user.deactivated');
    }

    private function rules(?User $user = null): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users')->ignore($user)],
            'password' => [$user ? 'nullable' : 'required', Password::min(8)],
            'role' => ['required', 'in:admin,secretary,employee'],
            'job_title' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'default_helper_id' => ['nullable', 'exists:users,id'],
            'is_active' => ['boolean'],
        ];
    }
}
