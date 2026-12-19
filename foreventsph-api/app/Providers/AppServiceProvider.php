<?php

namespace App\Providers;

use App\Services\Entitlements\EntitlementService;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Entitlement lookups are cached for one request or queued job only (MASTER_BLUEPRINT §10.3).
        $this->app->scoped(EntitlementService::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Catch lazy loading (N+1), silently discarded attributes and missing
        // attributes during development and tests; never in production.
        Model::shouldBeStrict(! $this->app->isProduction());

        // Default API budget: per signed-in user, otherwise per IP address.
        RateLimiter::for('api', function (Request $request) {
            return Limit::perMinute((int) config('app.api_rate_limit', 60))
                ->by($request->user()?->id ?: $request->ip());
        });
    }
}
