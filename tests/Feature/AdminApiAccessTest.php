<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Route as Router;
use Tests\TestCase;

/** Every admin API route, including ones added later, refuses guests, customers and suppliers. */
class AdminApiAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_admins_reach_the_admin_api(): void
    {
        $this->seed(RoleSeeder::class);
        config(['app.api_rate_limit' => 1000]); // more routes than one user may call in a minute
        // Without record lookup a made-up id reaches the permission check instead of a 404.
        $this->withoutMiddleware([SubstituteBindings::class, ThrottleRequests::class]);
        $routes = collect(Router::getRoutes()->getRoutes())->filter(fn (Route $route): bool => str_starts_with($route->uri(), 'api/v1/admin/'));
        $this->assertGreaterThan(50, $routes->count());
        $call = fn (Route $route) => $this->json($route->methods()[0], '/'.preg_replace('/\{[^}]+\}/', 'x', $route->uri()));

        foreach ($routes as $route) {
            $call($route)->assertUnauthorized();
        }
        foreach (['customer', 'supplier'] as $role) {
            $user = User::factory()->create();
            $user->assignRole($role);
            $this->actingAs($user);
            foreach ($routes as $route) {
                $this->assertSame(403, $call($route)->status(), "{$role} {$route->methods()[0]} {$route->uri()}");
            }
        }
    }
}
