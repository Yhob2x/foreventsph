<?php

namespace App\Providers;

use App\Http\Controllers\Api\Public\SupplierInquiryController;
use App\Http\Middleware\EnsureUserIsActive;
use App\Http\Middleware\ThrottleVisitors;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Entitlements\EntitlementService;
use App\Services\EventRequests\EventRequestService;
use App\Services\EventRequests\OpenJobService;
use App\Services\Inquiries\InquiryMessageService;
use App\Services\Support\SupportService;
use App\Support\Auth\KnownAdminDevice;
use App\Support\VisitorAddress;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Logout;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Console\ServeCommand;
use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Entitlement lookups are cached for one request or queued job only (MASTER_BLUEPRINT §10.3).
        $this->app->scoped(EntitlementService::class);

        // Every `throttle:` in the routes; bound here so tests can still switch ThrottleRequests off.
        $this->app->bind(ThrottleRequests::class, ThrottleVisitors::class);

        // `php artisan serve` drops TEMP/TMP, so on Windows PHP cannot store uploads
        // ("unable to create a temporary file") and the browser reports a lost connection.
        ServeCommand::$passthroughVariables = [...ServeCommand::$passthroughVariables, 'TEMP', 'TMP'];
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Catch lazy loading (N+1), silently discarded attributes and missing
        // attributes during development and tests; never in production.
        Model::shouldBeStrict(! $this->app->isProduction());

        $proxies = trim((string) config('app.trusted_proxies'));
        if ($proxies !== '') {
            TrustProxies::at($proxies === '*' ? '*' : array_map('trim', explode(',', $proxies)));
        }

        Event::listen(function (Login $event): void {
            if (request()->hasSession() && $event->user instanceof User) {
                EnsureUserIsActive::markActive(request(), $event->user);
            }
        });

        // Laravel changes the remember token at sign-out only when getRememberToken() has one; for admins it never does.
        Event::listen(function (Logout $event): void {
            if ($event->user instanceof User && $event->user->isAdmin()) {
                $event->user->forceFill(['remember_token' => Str::random(60)])->save();
            }
        });

        // Default API budget: per signed-in user, otherwise per IP address.
        RateLimiter::for('api', function (Request $request) {
            // One page load is 8 to 10 requests, and several phones can share one account at guest check-in.
            // Sign-in, inquiries, reports and uploads keep their own strict limits.
            return ($user = $request->user())
                ? Limit::perMinute((int) config('app.api_rate_limit', 300))->by($user->id)
                : Limit::perMinute((int) config('app.api_guest_rate_limit', 300))->by(VisitorAddress::of($request));
        });

        // Named auth limiters (docs/API_DOCUMENTATION.md §3.2). Keys are hashed so raw emails
        // and IPs are not stored in the cache.
        // The per-IP limit stops one address from trying many emails.
        // Refused: JSON gets a 422, a plain form a redirect back; counting only the first would leave the second without a limit.
        // A 409 is an expired sign-in, where nothing was checked.
        $refused = fn ($response) => ! $response->isSuccessful() && $response->getStatusCode() !== 409;
        RateLimiter::for('login', fn (Request $request) => [
            Limit::perMinute(5)->by('login:'.self::limiterKey(self::emailKey($request).'|'.VisitorAddress::of($request))),
            Limit::perMinute(20)->by('login-ip:'.self::limiterKey(VisitorAddress::of($request))),
            // Wrong passwords for one account from any number of addresses. While it is reached, the right password is refused too,
            // except in a browser that admin signed in from before: it has its own count, so strangers cannot lock the admin out.
            Limit::perMinutes(15, 10)->by(($device = KnownAdminDevice::keyFor($request, self::text($request, 'email'))) !== null
                ? 'login-device:'.self::limiterKey($device)
                : 'login-account:'.self::limiterKey(self::emailKey($request)))
                ->after($refused),
        ]);
        // The code step after the password (BR-313): wrong codes are counted per account, so a new session or address gives
        // no new tries. As above, a browser the admin used before has its own count.
        RateLimiter::for('two-factor', function (Request $request) use ($refused) {
            // At sign-in the account is the one being signed in to, also when this session belongs to another account.
            $user = $request->is('two-factor-challenge') ? User::find($request->session()->get('login.id')) : $request->user();
            $address = Limit::perMinute(20)->by('two-factor-ip:'.self::limiterKey(VisitorAddress::of($request)));
            if ($user === null) {
                return $address; // no code is checked, and a count here would be shared by every visitor
            }
            $device = KnownAdminDevice::keyFor($request, $user->email, afterCode: true);

            return [
                $address,
                Limit::perMinutes(15, 10)->by($device !== null ? 'two-factor-device:'.self::limiterKey($device) : 'two-factor-account:'.self::limiterKey((string) $user->id))
                    ->after($refused),
            ];
        });
        RateLimiter::for('google-sign-in', fn (Request $request) => Limit::perMinute(10)
            ->by('google-sign-in:'.self::limiterKey(VisitorAddress::of($request))));
        // The per-IP limit stops one address from sending reset mail to many accounts.
        RateLimiter::for('password-reset', fn (Request $request) => [
            Limit::perMinutes(15, 3)->by('password-reset:'.self::limiterKey(self::emailKey($request).'|'.VisitorAddress::of($request))),
            Limit::perMinutes(15, 20)->by('password-reset-ip:'.self::limiterKey(VisitorAddress::of($request))),
        ]);
        RateLimiter::for('uploads', fn (Request $request) => Limit::perMinute(10)
            ->by('uploads:'.self::limiterKey((string) ($request->user()?->id ?: VisitorAddress::of($request)))));

        RateLimiter::for('appreciations', fn (Request $request) => Limit::perMinute(60)
            ->by('appreciations:'.self::limiterKey((string) ($request->user()?->id ?: VisitorAddress::of($request)))));

        RateLimiter::for('views', fn (Request $request) => Limit::perMinute(120)
            ->by('views:'.self::limiterKey((string) ($request->user('sanctum')?->id ?: VisitorAddress::of($request)))));

        // Suggestions while typing (WP-9.8): the box waits 200 ms, so a person stays far below this.
        RateLimiter::for('search-suggestions', fn (Request $request) => Limit::perMinute(120)
            ->by('search-suggestions:'.self::limiterKey((string) ($request->user('sanctum')?->id ?: VisitorAddress::of($request)))));

        RateLimiter::for('contact-clicks', fn (Request $request) => Limit::perMinute(60)
            ->by('contact-clicks:'.self::limiterKey((string) ($request->user('sanctum')?->id ?: VisitorAddress::of($request)))));

        // Event requests (WP-2.5): signed-in customers only, so one bucket per account. Only saved
        // requests count, so fixing a form error does not use up the day's allowance.
        RateLimiter::for('event-requests', fn (Request $request) => Limit::perDay(EventRequestService::DAILY_LIMIT)
            ->by('event-requests:'.self::limiterKey((string) $request->user()?->id))
            ->after(fn ($response) => $response->getStatusCode() === 201));

        // Event planner (WP-6.1): making, copying, inviting and publishing, per account. A refused form does not count.
        foreach (['event-plan-creates' => 20, 'event-plan-copies' => 10, 'event-plan-invites' => 20, 'event-plan-publish' => 10] as $name => $perHour) {
            RateLimiter::for($name, fn (Request $request) => Limit::perHour($perHour)
                ->by($name.':'.self::limiterKey((string) $request->user()?->id))
                ->after(fn ($response) => $response->isSuccessful()));
        }

        // Email from an admin to suppliers: a stolen session must not reach everyone again and again. Only sent ones count.
        RateLimiter::for('supplier-messages', fn (Request $request) => Limit::perHour(10)
            ->by('supplier-messages:'.self::limiterKey((string) $request->user()?->id))
            ->after(fn ($response) => $response->isSuccessful()));

        RateLimiter::for('favorites', fn (Request $request) => Limit::perMinute(60)
            ->by('favorites:'.self::limiterKey((string) ($request->user()?->id ?: VisitorAddress::of($request)))));

        // Promo Studio (WP-2.15): drawing a picture costs the server far more than a normal request.
        RateLimiter::for('promo-renders', fn (Request $request) => Limit::perMinute(40)
            ->by('promo-renders:'.self::limiterKey((string) $request->user()?->id)));
        // Library and saved-design thumbnails: a page shows many at once.
        RateLimiter::for('promo-images', fn (Request $request) => Limit::perMinute(300)
            ->by('promo-images:'.self::limiterKey((string) $request->user()?->id)));

        // Applications to open jobs (WP-8.1): each one shows the customer's notes. Only new ones count.
        RateLimiter::for('applications', fn (Request $request) => Limit::perDay(OpenJobService::DAILY_LIMIT)
            ->by('applications:'.self::limiterKey((string) $request->user()?->id))
            ->after(fn ($response) => $response->getStatusCode() === 201));

        // Proposal sends notify the customer, so withdraw-and-resend loops are capped (WP-3.3).
        RateLimiter::for('proposals', fn (Request $request) => Limit::perHour(30)
            ->by('proposals:'.self::limiterKey((string) $request->user()?->id)));

        // Direct inquiries use independent IP and per-supplier contact buckets. All identifiers
        // are hashed before becoming cache keys; the raw contact values never enter the cache.
        RateLimiter::for('inquiries', function (Request $request) {
            $supplier = $request->route('supplier');
            $supplierKey = $supplier instanceof Supplier
                ? (string) $supplier->getKey()
                : (string) $supplier;

            // Only saved inquiries count; a mistyped form must not use up someone's messages.
            $saved = fn ($response) => $response->getStatusCode() === 201;
            $limits = [
                Limit::perHour(SupplierInquiryController::HOURLY_IP_LIMIT)->by('inquiries:ip:'.self::limiterKey(VisitorAddress::of($request)))->after($saved),
            ];

            foreach (['contact_email', 'contact_mobile'] as $field) {
                $contact = mb_strtolower(self::text($request, $field));
                if ($contact !== '') {
                    $limits[] = Limit::perDay(SupplierInquiryController::DAILY_CONTACT_LIMIT)->by('inquiries:contact:'.self::limiterKey($supplierKey.'|'.$field.'|'.$contact))->after($saved);
                }
            }

            return $limits;
        });

        // Content reports (WP-2.11): 5 an hour per IP, and per account when signed in.
        RateLimiter::for('reports', function (Request $request) {
            $limits = [Limit::perHour(5)->by('reports:ip:'.self::limiterKey(VisitorAddress::of($request)))];
            if ($user = $request->user('sanctum')) {
                $limits[] = Limit::perHour(5)->by('reports:user:'.self::limiterKey((string) $user->getKey()));
            }

            return $limits;
        });

        // Inquiry messages (WP-2.6): provisional default, owner to confirm. Only saved messages count.
        RateLimiter::for('inquiry-messages', fn (Request $request) => Limit::perHour(InquiryMessageService::HOURLY_LIMIT)
            ->by('inquiry-messages:'.self::limiterKey((string) $request->user()?->id))
            ->after(fn ($response) => $response->getStatusCode() === 201));

        // Help chat (WP-9.15). Every try counts, so many at the same moment cannot all pass. Phones on mobile data share addresses.
        RateLimiter::for('help-messages', fn (Request $request) => Limit::perHour(30)
            ->by('help-messages:'.self::limiterKey((string) ($request->user('sanctum')?->id ?: VisitorAddress::of($request)))));

        // New support tickets (WP-9.18): each one can carry files and tells every admin. Every try counts, as above.
        RateLimiter::for('support-tickets', fn (Request $request) => Limit::perHour(SupportService::HOURLY_TICKETS)
            ->by('support-tickets:'.self::limiterKey((string) $request->user()?->id)));

        RateLimiter::for('verification-resend', fn (Request $request) => Limit::perHour(6)
            ->by('verification:'.($request->user()?->id ?: self::limiterKey(VisitorAddress::of($request)))));

        // Passwords (only admins have one): at least 12 characters, at most 72 bytes (bcrypt limit). The breach check is an
        // external call to Have I Been Pwned and stays off until the owner approves it.
        Password::defaults(function () {
            $rule = Password::min(12)->max(72);

            return config('auth.check_breached_passwords') ? $rule->uncompromised() : $rule;
        });

        // Links in auth emails open the app's pages, which relay them to the endpoints. The host comes from
        // APP_URL, never from the request: a forged Host header must not decide where a token is sent.
        ResetPassword::createUrlUsing(fn (User $user, string $token) => self::appUrl('/reset-password')
            .'?'.http_build_query(['token' => $token, 'email' => $user->getEmailForPasswordReset()]));

        VerifyEmail::createUrlUsing(function (User $user) {
            $apiUrl = URL::temporarySignedRoute(
                'api.v1.auth.verification.verify',
                now()->addMinutes((int) config('auth.verification.expire', 60)),
                ['user' => $user->ulid, 'hash' => sha1($user->getEmailForVerification())],
            );

            return self::appUrl('/verify-email').'?'.http_build_query(['verify_url' => $apiUrl]);
        });
    }

    private static function appUrl(string $path): string
    {
        return rtrim((string) config('app.url'), '/').$path;
    }

    /** MySQL finds "ádmin@…" and "admin@…" as the same account, so both must share one limit. */
    private static function emailKey(Request $request): string
    {
        // Lower case first, as sign-in does: Str::ascii drops letters like the Kelvin sign, which lower case turns into "k".
        return Str::ascii(mb_strtolower(self::text($request, 'email')));
    }

    /** A field as text; an array or other shape counts as empty here and is refused by validation. */
    private static function text(Request $request, string $field): string
    {
        $value = $request->input($field);

        return is_string($value) ? trim($value) : '';
    }

    private static function limiterKey(string $value): string
    {
        return hash('sha256', $value);
    }
}
