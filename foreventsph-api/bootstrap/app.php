<?php

use App\Http\Middleware\AssignRequestId;
use App\Http\Middleware\EnsureAdminTwoFactor;
use App\Http\Middleware\EnsureUserIsActive;
use App\Support\ApiErrorRenderer;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Spatie\Permission\Middleware\RoleMiddleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withSchedule(function (Schedule $schedule): void {
        $schedule->command('verification:evidence-purge')->daily()->withoutOverlapping();
        $schedule->command('account:purge-deleted')->daily()->withoutOverlapping();
    })
    ->withMiddleware(function (Middleware $middleware): void {
        // Correlation id on every request (web + api).
        $middleware->prepend(AssignRequestId::class);

        // Sanctum first-party SPA (cookie/session) authentication for the React app.
        $middleware->statefulApi();

        // API guests get a 401 JSON envelope, never a redirect to a login page.
        $middleware->redirectGuestsTo(fn (Request $request) => $request->is('api/*') ? null : config('app.frontend_url').'/supplier/login');

        $middleware->alias([
            'active' => EnsureUserIsActive::class,
            'admin.2fa' => EnsureAdminTwoFactor::class,
            'role' => RoleMiddleware::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // One consistent error envelope for every API failure.
        $exceptions->render(function (Throwable $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return ApiErrorRenderer::render($e, $request);
            }

            return null;
        });
    })->create();
