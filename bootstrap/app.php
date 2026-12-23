<?php

use App\Http\Middleware\AssignRequestId;
use App\Http\Middleware\EnsureUserIsActive;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\RedirectUnlessRole;
use App\Support\ApiErrorRenderer;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Spatie\Permission\Middleware\RoleMiddleware;
use Symfony\Component\HttpFoundation\Response;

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
        $schedule->command('event-requests:expire')->daily()->withoutOverlapping();
        $schedule->command('proposals:expire')->daily()->withoutOverlapping();
        $schedule->command('share-cards:prune')->daily()->withoutOverlapping();
        // "Most viewed" and response rate (WP-3.5): just after midnight in the Philippines.
        $schedule->command('suppliers:refresh-views')->dailyAt('00:15')->timezone('Asia/Manila')->withoutOverlapping();
    })
    ->withMiddleware(function (Middleware $middleware): void {
        // Correlation id on every request (web + api).
        $middleware->prepend(AssignRequestId::class);

        // Outside local and tests, only the APP_URL host and its subdomains are answered.
        $middleware->trustHosts();

        $middleware->web(append: [HandleInertiaRequests::class]);

        // Sanctum session authentication for the same-origin JSON endpoints the pages call.
        $middleware->statefulApi();

        // API guests get a 401 JSON envelope; page guests go to the sign-in page and come back afterwards.
        $middleware->redirectGuestsTo(fn (Request $request) => $request->is('api/*') ? null : '/sign-in?'.http_build_query(['redirect' => $request->getRequestUri()]));

        $middleware->alias([
            'active' => EnsureUserIsActive::class,
            'role' => RoleMiddleware::class,
            'role.page' => RedirectUnlessRole::class,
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

        // Missing pages show the app's own not-found page.
        $exceptions->respond(function (Response $response, Throwable $e, Request $request) {
            if ($response->getStatusCode() === 404 && ! $request->is('api/*') && ! $request->expectsJson()) {
                return Inertia::render('not-found')->toResponse($request)->setStatusCode(404);
            }

            return $response;
        });
    })->create();
