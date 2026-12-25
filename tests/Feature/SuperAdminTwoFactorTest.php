<?php

namespace Tests\Feature;

use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\User;
use App\Support\Auth\KnownAdminDevice;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Route as Routes;
use Illuminate\Support\Facades\Session;
use Illuminate\Testing\TestResponse;
use PragmaRX\Google2FA\Google2FA;
use Tests\TestCase;

/** WP-9.6, BR-313: a super admin signs in with a password and a code from an authenticator app. */
class SuperAdminTwoFactorTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'correct-horse-battery';

    private const SECRET = 'JBSWY3DPEHPK3PXP';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
    }

    private function superAdmin(bool $setUp = true): User
    {
        $factory = User::factory();
        $user = ($setUp ? $factory->withTwoFactor(self::SECRET) : $factory)->create(['email' => 'root@example.test', 'password' => self::PASSWORD]);
        $user->assignRole('super_admin');

        return $user;
    }

    /** The next request reads the user from the session again, as a real one does. */
    private function nextRequest(): static
    {
        app('auth')->forgetGuards();

        return $this;
    }

    private function password(): TestResponse
    {
        return $this->nextRequest()->postJson('/login', ['email' => 'root@example.test', 'password' => self::PASSWORD]);
    }

    private function code(mixed $code): TestResponse
    {
        return $this->nextRequest()->postJson('/two-factor-challenge', ['code' => $code]);
    }

    private function currentCode(string $secret = self::SECRET): string
    {
        return (new Google2FA)->getCurrentOtp($secret);
    }

    private function actions(): array
    {
        return AuditLog::query()->orderBy('id')->pluck('action')->all();
    }

    public function test_the_password_alone_signs_nobody_in_and_the_code_does(): void
    {
        $user = $this->superAdmin();

        $this->password()->assertOk()->assertExactJson(['two_factor' => true])->assertCookieMissing(KnownAdminDevice::COOKIE);
        $this->nextRequest()->getJson('/api/v1/me')->assertUnauthorized();
        $this->nextRequest()->get('/admin')->assertRedirect('/admin/login?redirect=%2Fadmin');
        $this->assertSame([], $this->actions());

        $this->code('000000')->assertUnprocessable()->assertJsonPath('error.details.code.0', 'That code is not right. Enter the code your app shows now, or a recovery code you have not used.');
        $this->nextRequest()->getJson('/api/v1/me')->assertUnauthorized();

        $code = $this->currentCode();
        $this->code(substr($code, 0, 3).' '.substr($code, 3))->assertOk()->assertJsonPath('data.id', $user->ulid)->assertCookie(KnownAdminDevice::COOKIE);
        $this->nextRequest()->getJson('/api/v1/admin/audit-logs')->assertOk();
        $this->assertSame(['admin.two_factor.failed', 'admin.signed_in'], $this->actions());

        // Somebody who read the code over a shoulder cannot use it again.
        $this->nextRequest()->postJson('/logout')->assertNoContent();
        $this->password()->assertOk();
        $this->code($code)->assertUnprocessable();
    }

    public function test_a_recovery_code_works_once(): void
    {
        $this->superAdmin();

        $this->password()->assertOk();
        $this->code('AAAAA-11111')->assertOk();
        $this->assertContains('admin.two_factor.recovery_code_used', $this->actions());

        $this->nextRequest()->postJson('/logout')->assertNoContent();
        $this->password()->assertOk();
        $this->code('aaaaa-11111')->assertUnprocessable();
        $this->code('bbbbb-22222')->assertOk();
    }

    public function test_the_code_step_needs_a_password_step_from_the_last_five_minutes(): void
    {
        $this->superAdmin();
        $this->code($this->currentCode())->assertConflict()->assertJsonPath('error.code', 'SIGN_IN_EXPIRED');

        $this->password()->assertOk();
        $this->travel(5)->minutes();
        $this->code($this->currentCode())->assertConflict();
        $this->nextRequest()->getJson('/api/v1/me')->assertUnauthorized();
    }

    public function test_an_account_suspended_between_the_two_steps_stays_out(): void
    {
        $user = $this->superAdmin();
        $this->password()->assertOk();
        $user->forceFill(['status' => UserStatus::Suspended])->save();

        $this->code($this->currentCode())->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_SUSPENDED');
        $this->nextRequest()->getJson('/api/v1/me')->assertUnauthorized();
    }

    public function test_odd_code_values_are_wrong_codes_and_not_errors(): void
    {
        $this->superAdmin();
        $this->password()->assertOk();
        foreach ([null, '', ['123456'], '12345', 123456, "123456\n1", str_repeat('é', 500)] as $odd) {
            $this->code($odd)->assertUnprocessable();
        }
    }

    public function test_codes_cannot_be_guessed_from_new_sessions_and_addresses(): void
    {
        $this->superAdmin();
        foreach (range(1, 10) as $n) {
            Session::flush();
            $this->withServerVariables(['REMOTE_ADDR' => "203.0.113.{$n}"]);
            $this->password()->assertOk();
            $this->code('000000')->assertUnprocessable();
        }

        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.99']);
        $this->password()->assertOk();
        $this->code($this->currentCode())->assertTooManyRequests();
    }

    public function test_guesses_from_elsewhere_do_not_lock_out_the_browser_the_super_admin_uses(): void
    {
        $this->superAdmin();
        $this->password()->assertOk();
        $device = $this->code('aaaaa-11111')->assertOk()->getCookie(KnownAdminDevice::COOKIE)->getValue();
        $this->nextRequest()->postJson('/logout')->assertNoContent();

        $this->password()->assertOk();
        foreach (range(1, 10) as $_) {
            $this->code('000000')->assertUnprocessable();
        }
        $this->code($this->currentCode())->assertTooManyRequests();

        $this->travel(61)->seconds();
        $this->withCredentials()->withCookie(KnownAdminDevice::COOKIE, $device);
        $this->password()->assertOk()->assertExactJson(['two_factor' => true]); // known, but the code is still asked for
        $this->code($this->currentCode())->assertOk();
    }

    /** Every admin route, so a new one cannot be forgotten. */
    public function test_without_the_second_step_every_admin_page_and_endpoint_is_closed(): void
    {
        $user = $this->superAdmin(setUp: false);
        $this->password()->assertOk()->assertJsonPath('data.id', $user->ulid);

        $checked = 0;
        foreach (Routes::getRoutes() as $route) {
            /** @var Route $route */
            if (preg_match('#^(api/v1/)?admin(/|$)#', $route->uri()) !== 1 || $route->uri() === 'admin/login' || str_contains($route->uri(), 'two-factor')) {
                continue;
            }
            $this->assertContains('active', $route->gatherMiddleware(), $route->uri());
            $checked++;
        }
        $this->assertGreaterThan(100, $checked);

        foreach (['/admin', '/admin/users', '/admin/plans'] as $page) {
            $this->nextRequest()->get($page)->assertRedirect('/admin/two-factor');
        }
        foreach ([['GET', 'audit-logs'], ['GET', 'users'], ['GET', 'plans'], ['GET', 'promo/templates'], ['POST', 'categories'], ['PUT', 'event-plan-weights']] as [$method, $path]) {
            $this->nextRequest()->json($method, "/api/v1/admin/{$path}")->assertForbidden()->assertJsonPath('error.code', 'TWO_FACTOR_SETUP_REQUIRED');
        }
        $this->nextRequest()->getJson('/api/v1/me')->assertOk();
        $this->nextRequest()->get('/admin/two-factor')->assertOk()->assertInertia(fn ($page) => $page->component('admin/two-factor'));
    }

    public function test_setting_it_up_opens_the_admin_area_here_and_ends_the_other_sign_ins(): void
    {
        $user = $this->superAdmin(setUp: false);
        $this->password()->assertOk();
        $this->nextRequest()->getJson('/api/v1/me')->assertOk();
        $other = Session::all(); // another browser signed in with the password only

        $first = $this->nextRequest()->postJson('/api/v1/admin/two-factor')->assertOk()->json('data.secret');
        $setup = $this->nextRequest()->postJson('/api/v1/admin/two-factor')->assertOk();
        $secret = $setup->json('data.secret');
        $this->assertNotSame($first, $secret);
        $this->assertStringStartsWith('<svg', $setup->json('data.qr_svg'));
        $this->assertNull($user->fresh()->two_factor_confirmed_at);

        $this->nextRequest()->postJson('/api/v1/admin/two-factor/confirm', ['code' => $this->currentCode($first)])->assertUnprocessable();
        $codes = $this->nextRequest()->postJson('/api/v1/admin/two-factor/confirm', ['code' => $this->currentCode($secret)])->assertOk()->json('data.recovery_codes');
        $this->assertCount(8, array_unique($codes));
        $this->assertContains('admin.two_factor.enabled', $this->actions());

        $this->nextRequest()->getJson('/api/v1/admin/audit-logs')->assertOk();
        $this->nextRequest()->get('/admin/two-factor')->assertRedirect('/admin');
        // Neither the key nor the codes can be read or replaced any more.
        $this->nextRequest()->postJson('/api/v1/admin/two-factor')->assertUnprocessable();
        $this->nextRequest()->postJson('/api/v1/admin/two-factor/confirm', ['code' => '000000'])->assertUnprocessable();
        $this->assertStringNotContainsString($secret, $this->nextRequest()->getJson('/api/v1/me')->getContent());

        Session::flush();
        $this->nextRequest()->withSession($other)->getJson('/api/v1/me')->assertUnauthorized();
        Cache::flush(); // a used code is refused; a person waits for the next one
        $this->password()->assertExactJson(['two_factor' => true]);
        $this->code($this->currentCode($secret))->assertOk();
    }

    public function test_plain_admins_keep_signing_in_with_a_password_only(): void
    {
        $user = $this->superAdmin(setUp: false);
        $user->syncRoles('admin');

        $this->password()->assertOk()->assertJsonPath('data.id', $user->ulid);
        $this->nextRequest()->getJson('/api/v1/admin/audit-logs')->assertOk();
        $this->nextRequest()->get('/admin/two-factor')->assertRedirect('/admin');
        $this->nextRequest()->postJson('/api/v1/admin/two-factor')->assertForbidden();
    }

    public function test_the_server_command_turns_it_off_and_ends_the_open_sign_ins(): void
    {
        $user = $this->superAdmin();
        $this->password()->assertOk();
        $this->code($this->currentCode())->assertOk();
        $this->nextRequest()->getJson('/api/v1/me')->assertOk();

        $this->artisan('app:reset-admin-two-factor', ['email' => 'nobody@example.test'])->assertFailed();
        $this->artisan('app:reset-admin-two-factor', ['email' => ' ROOT@example.test'])->assertSuccessful();

        $this->assertNull($user->fresh()->two_factor_secret);
        $this->assertContains('admin.two_factor.reset', $this->actions());
        $this->nextRequest()->getJson('/api/v1/me')->assertUnauthorized();
        $this->password()->assertOk()->assertJsonPath('data.id', $user->ulid);
        $this->nextRequest()->get('/admin')->assertRedirect('/admin/two-factor');
    }
}
