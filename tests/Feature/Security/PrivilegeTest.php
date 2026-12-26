<?php

namespace Tests\Feature\Security;

use App\Enums\UserStatus;
use App\Models\User;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route as Router;
use Tests\TestCase;

/** Reaching for more rights than the account has. */
class PrivilegeTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, ConsentTextSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
    }

    private function user(string $role, bool $twoFactor = false): User
    {
        $user = ($twoFactor ? User::factory()->withTwoFactor('JBSWY3DPEHPK3PXP') : User::factory())->create();
        $user->assignRole($role);

        return $user->fresh();
    }

    public function test_a_plain_admin_gets_403_on_every_super_admin_endpoint(): void
    {
        $this->withoutMiddleware([SubstituteBindings::class, ThrottleRequests::class]);
        $routes = collect(Router::getRoutes()->getRoutes())->filter(fn (Route $route) => str_starts_with($route->uri(), 'api/v1/admin/'));
        $superOnly = array_map(fn (string $permission) => "can:{$permission}", RoleSeeder::SUPER_ADMIN_ONLY_PERMISSIONS);
        $this->actingAs($this->user('admin'));
        $checked = 0;
        foreach ($routes as $route) {
            $middleware = $route->gatherMiddleware();
            $guards = array_filter($middleware, fn ($name) => is_string($name) && preg_match('/^(can|role|permission):/', $name) === 1);
            $this->assertNotEmpty($guards, "{$route->uri()} names no right");
            if (array_intersect($superOnly, $guards) !== [] || in_array('role:super_admin', $guards, true)) {
                $this->assertSame(403, $this->json($route->methods()[0], '/'.preg_replace('/\{[^}]+\}/', 'x', $route->uri()))->status(), $route->uri());
                $checked++;
            }
        }
        $this->assertGreaterThan(10, $checked);
    }

    public function test_other_spellings_of_the_admin_address_open_nothing(): void
    {
        $paths = ['/admin', '/admin/', '//admin', '/%61dmin', '/admin/users', '/admin%2Fusers', '/index.php/admin/users'];
        foreach ([null, 'customer', 'supplier'] as $role) {
            $role === null ? null : $this->actingAs($this->user($role));
            foreach ($paths as $path) {
                $response = $this->get($path);
                $this->assertContains($response->status(), [302, 404], ($role ?? 'guest')." {$path}");
                if ($response->status() === 302) {
                    $this->assertStringContainsString('/admin/login', (string) $response->headers->get('Location'));
                }
            }
            foreach (['/administrator', '/Admin', '/dashboard', '/telescope', '/horizon', '/log-viewer', '/_debugbar', '/api/admin/users'] as $path) {
                $this->get($path)->assertNotFound();
            }
        }
    }

    public function test_a_super_admin_without_the_code_step_gets_in_by_no_other_spelling(): void
    {
        $this->actingAs($this->user('super_admin'));
        foreach (['/admin/', '/%61dmin/users', '/admin%2Fusers', '/admin/two-factor/../users'] as $path) {
            $this->assertContains($this->get($path)->status(), [302, 404], $path);
        }
        foreach (['/api/v1/%61dmin/users', '/api/v1/admin/users/', '/api/v1/admin/two-factor/../users'] as $path) {
            $this->assertContains($this->getJson($path)->status(), [403, 404], $path);
        }
    }

    public function test_the_profile_form_changes_no_rights(): void
    {
        $user = $this->user('customer');
        $email = $user->email;
        $this->actingAs($user)->patchJson('/api/v1/me', [
            'name' => 'New Name', 'role' => 'super_admin', 'roles' => ['admin'], 'is_admin' => true, 'status' => 'suspended', 'email' => 'taken@example.test',
            'email_verified_at' => null, 'password' => 'a-brand-new-password', 'google_id' => '999', 'two_factor_confirmed_at' => now()->toDateTimeString(),
        ])->assertOk();

        $fresh = $user->fresh();
        $this->assertSame(['New Name', $email, ['customer'], UserStatus::Active], [$fresh->name, $fresh->email, $fresh->getRoleNames()->all(), $fresh->status]);
        $this->assertSame([$user->google_id, $user->password, null], [$fresh->google_id, $fresh->password, $fresh->two_factor_confirmed_at]);
        $this->getJson('/api/v1/admin/users')->assertForbidden();
    }

    public function test_google_sign_in_without_a_browser_session_fails_cleanly(): void
    {
        config(['services.google.client_id' => 'client']);
        Http::fake(['oauth2.googleapis.com/*' => Http::response([
            'iss' => 'https://accounts.google.com', 'aud' => 'client', 'sub' => '42', 'email' => 'ana@example.test', 'email_verified' => 'true', 'name' => 'Ana', 'exp' => (string) (time() + 600),
        ])]);
        $this->flushHeaders();
        $status = $this->postJson('/api/v1/auth/google', ['credential' => 'x', 'account_type' => 'customer', 'accept_terms' => true])->status();

        $this->assertLessThan(500, $status, 'Accounts made: '.User::count());
    }

    public function test_seeding_creates_no_accounts(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->assertSame(0, User::withTrashed()->count());
    }
}
