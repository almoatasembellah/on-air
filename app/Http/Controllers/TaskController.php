<?php

namespace App\Http\Controllers;

use App\Models\Task;
use App\Models\User;
use App\Notifications\OfficeAlert;
use App\Support\Realtime;
use Illuminate\Http\Request;

class TaskController extends Controller
{
    public function store(Request $request)
    {
        $me = $request->user();
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'due_date' => ['required', 'date'],
            'priority' => ['required', 'in:low,normal,high,urgent'],
            'user_id' => ['nullable', 'exists:users,id'],
        ]);

        $data['user_id'] = $me->canManageOthers() && ! empty($data['user_id']) ? $data['user_id'] : $me->id;
        $task = Task::create([...$data, 'created_by' => $me->id]);

        if ($task->user_id != $me->id) {
            Realtime::notify(User::find($task->user_id), new OfficeAlert(
                type: 'task',
                title: $task->title,
                body: $task->due_date->format('Y-m-d'),
                url: '/reports',
                extra: ['actor' => $me->name, 'priority' => $task->priority],
            ));
        }

        return back()->with('success', 'task.saved');
    }

    public function update(Request $request, Task $task)
    {
        $this->authorizeTask($request, $task);
        $task->update($request->validate([
            'done' => ['sometimes', 'boolean'],
            'title' => ['sometimes', 'string', 'max:255'],
            'due_date' => ['sometimes', 'date'],
            'priority' => ['sometimes', 'in:low,normal,high,urgent'],
        ]));

        return back();
    }

    public function destroy(Request $request, Task $task)
    {
        $this->authorizeTask($request, $task);
        $task->delete();

        return back()->with('success', 'task.deleted');
    }

    private function authorizeTask(Request $request, Task $task): void
    {
        $me = $request->user();
        abort_unless($me->canManageOthers() || $task->user_id == $me->id, 403);
    }
}
