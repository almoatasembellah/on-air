<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Usage: ->middleware('perm:users.view') — requires at least "own" level. */
class EnsurePermission
{
    public function handle(Request $request, Closure $next, string $key): Response
    {
        abort_unless($request->user()?->may($key), 403);

        return $next($request);
    }
}
