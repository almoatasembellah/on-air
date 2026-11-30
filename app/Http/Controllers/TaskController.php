<?php

namespace App\Http\Controllers;

use App\Models\Task;
use App\Models\User;
use App\Notifications\OfficeAlert;
use App\Support\Realtime;
use Illuminate\Http\Request;

/**
 * Tasks: title, purpose, deadline (date + time) and level of importance.
 * When a task is ticked off it lands in that day's report, and whoever assigned it is told right away.
 * Permissions: tasks.create / edit / delete — own = their tasks, all = assign / manage anyone's.
 */
class TaskController extends Controller
{
    public function store(Request $request)
    {
        $me = $request->user();
        abort_unless($me->may('tasks.create'), 403);

        $data = $request->validate([
            ...$this->rules(),
            'user_id' => ['nullable', 'exists:users,id'],
        ]);

        $data['user_id'] = $me->mayAll('tasks.create') && ! empty($data['user_id']) ? $data['user_id'] : $me->id;
        $task = Task::create([...$data, 'created_by' => $me->id]);

        if ($task->user_id != $me->id) {
            Realtime::notify(User::find($task->user_id), new OfficeAlert(
                type: 'task',
                title: $task->title,
                body: $task->due_at->format('Y-m-d H:i'),
                level: in_array($task->priority, ['high', 'urgent'], true) ? 'important' : 'info',
                url: '/',
                extra: ['actor' => $me->name, 'priority' => $task->priority, 'purpose' => $task->purpose],
            ));
        }

        return back()->with('success', 'task.saved');
    }

    public function update(Request $request, Task $task)
    {
        $me = $request->user();
        abort_unless($me->mayOn('tasks.edit', [$task->user_id, $task->created_by]), 403);

        $data = $request->validate([
            'done' => ['sometimes', 'boolean'],
            ...collect($this->rules())->map(fn ($r) => ['sometimes', ...$r])->all(),
        ]);
        $finishedNow = ($data['done'] ?? false) && ! $task->done;
        $task->update($data);

        // Done → tell the person who assigned it (it is already in today's report).
        if ($finishedNow && $task->created_by != $me->id && $creator = User::find($task->created_by)) {
            Realtime::notify($creator, new OfficeAlert(
                type: 'task_done',
                title: $task->title,
                body: $task->user?->name ?? '',
                url: '/reports?user='.$task->user_id,
                extra: ['actor' => $me->name, 'late' => $task->due_at && $task->completed_at?->gt($task->due_at)],
            ));
        }

        return back()->with('success', $finishedNow ? 'task.finished' : 'task.updated');
    }

    public function destroy(Request $request, Task $task)
    {
        abort_unless($request->user()->mayOn('tasks.delete', [$task->user_id, $task->created_by]), 403);
        $task->delete();

        return back()->with('success', 'task.deleted');
    }

    private function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:255'],
            'purpose' => ['nullable', 'string', 'max:2000'],
            'due_at' => ['required', 'date'],
            'priority' => ['required', 'in:'.implode(',', Task::LEVELS)],
        ];
    }
}
