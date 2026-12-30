<?php

use App\Http\Middleware\AssignRequestId;
use App\Http\Middleware\EnsureUserIsActive;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\RedirectUnlessRole;
use App\Http\Middleware\RefuseMalformedInput;
use App\Http\Middleware\SecurityHeaders;
use App\Support\ApiErrorRenderer;
use App\Support\SystemStatus;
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
        // 60: when the server stops during a run, the lock ends after an hour and not after a day.
        $schedule->command('verification:evidence-purge')->daily()->withoutOverlapping(60);
        $schedule->command('account:purge-deleted')->daily()->withoutOverlapping(60);
        // Inquiries, event requests and deleted businesses whose retention period is over (O-09, BR-291).
        $schedule->command('retention:purge')->daily()->withoutOverlapping(60);
        // Requests whose matching job failed or was lost (O-12, BR-161).
        $schedule->command('event-requests:match --stuck')->hourly()->withoutOverlapping(60);
        $schedule->command('event-requests:expire')->daily()->withoutOverlapping(60);
        $schedule->command('proposals:expire')->daily()->withoutOverlapping(60);
        // In-app reminders for plan tasks and dates (WP-6.1), once each, in the Philippine morning.
        $schedule->command('event-plans:remind')->dailyAt('08:00')->timezone('Asia/Manila')->withoutOverlapping(60);
        // Asks suppliers, once per inquiry, whether they were hired after the event (WP-9.16).
        $schedule->command('inquiries:remind-outcomes')->dailyAt('08:00')->timezone('Asia/Manila')->withoutOverlapping(60);
        // Inquiries nobody opened for two days, once each (WP-9.35).
        $schedule->command('inquiries:remind-unanswered')->dailyAt('09:30')->timezone('Asia/Manila')->withoutOverlapping(60);
        // One email a day to each admin while work waits for them (WP-9.33).
        $schedule->command('admin:remind-queues')->dailyAt('08:30')->timezone('Asia/Manila')->withoutOverlapping(60);
        // Owners whose next step is waiting, once per step (WP-9.20).
        $schedule->command('suppliers:remind-next-step')->dailyAt('09:00')->timezone('Asia/Manila')->withoutOverlapping(60);
        // The admin overview says so when this stops (WP-9.20).
        $schedule->call(SystemStatus::schedulerRan(...))->everyMinute()->name('scheduler-heartbeat');
        $schedule->command('subscriptions:advance')->hourly()->withoutOverlapping(60);
        $schedule->command('share-cards:prune')->daily()->withoutOverlapping(60);
        // Failed jobs are kept 30 days for diagnosis, then removed.
        $schedule->command('queue:prune-failed --hours=720')->daily()->withoutOverlapping(60);
        // "Most viewed" and response rate (WP-3.5): just after midnight in the Philippines.
        $schedule->command('suppliers:refresh-views')->dailyAt('00:15')->timezone('Asia/Manila')->withoutOverlapping(60);
        // Private supplier points (owner decision 2026-12-24); idempotent.
        // Before midnight, so Sunday's actions still land in their own week (late awards move to the current week).
        $schedule->command('suppliers:award-points')->dailyAt('23:50')->timezone('Asia/Manila')->withoutOverlapping(60);

        // A task that fails shows on the admin overview until it works again (WP-9.20).
        foreach ($schedule->events() as $event) {
            if ($event->command !== null) {
                $task = trim((string) preg_replace('/^.*artisan[\'"]?\s+/', '', $event->command));
                $event->onFailure(fn () => SystemStatus::taskFailed($task))->onSuccess(fn () => SystemStatus::taskFinished($task));
            }
        }
    })
    ->withMiddleware(function (Middleware $middleware): void {
        // Correlation id on every request (web + api).
        $middleware->prepend(AssignRequestId::class);
        $middleware->append(SecurityHeaders::class);
        $middleware->append(RefuseMalformedInput::class);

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
            if ($request->is('api/*') || $request->expectsJson()) {
                return $response;
            }
            $status = $response->getStatusCode();
            if ($status === 404) {
                return Inertia::render('not-found')->toResponse($request)->setStatusCode(404);
            }
            // An expired session on a form: go back to the page, which brings a fresh CSRF token.
            if ($status === 419) {
                return back();
            }
            // Branded pages instead of the stock ones; with APP_DEBUG on, developers keep the full error page.
            if (in_array($status, [403, 429, 500, 503], true) && (! config('app.debug') || $status !== 500)) {
                $page = Inertia::render('error', ['status' => $status])->toResponse($request)->setStatusCode($status);
                if ($response->headers->has('Retry-After')) {
                    $page->headers->set('Retry-After', $response->headers->get('Retry-After'));
                }

                return $page;
            }

            return $response;
        });
    })->create();
