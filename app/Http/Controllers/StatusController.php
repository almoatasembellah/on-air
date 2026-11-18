<?php

namespace App\Http\Controllers;

use App\Events\StatusChanged;
use App\Support\Realtime;
use Illuminate\Http\Request;

class StatusController extends Controller
{
    public function __invoke(Request $request)
    {
        $data = $request->validate([
            'status' => ['required', 'in:available,busy,dnd'],
            'status_message' => ['nullable', 'string', 'max:120'],
        ]);

        $user = $request->user();
        $user->update($data);

        Realtime::broadcast(new StatusChanged($user->toCard()));

        return back();
    }
}
