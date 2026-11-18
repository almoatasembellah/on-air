<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\DailyReport;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Inertia\Inertia;

class ReportController extends Controller
{
    public function __invoke(Request $request, DailyReport $reports)
    {
        $me = $request->user();
        $data = $request->validate([
            'date' => ['nullable', 'date'],
            'user' => ['nullable', 'integer', 'exists:users,id'],
        ]);

        $target = $me->canManageOthers() && ! empty($data['user']) ? User::findOrFail($data['user']) : $me;
        $date = CarbonImmutable::parse($data['date'] ?? today());

        return Inertia::render('Reports', [
            'report' => $reports->build($target, $date),
        ]);
    }
}
