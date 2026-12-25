<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\User;
use App\Support\Auth\KnownAdminDevice;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Password;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** Plain admins have a password only, so that sign-in itself is strict (SECURITY_GUIDELINES §3.1). Super admins: SuperAdminTwoFactorTest. */
class AdminSignInHardeningTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'correct-horse-battery';

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        // Same-origin requests, so Sanctum treats them as stateful (session + CSRF).
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $this->admin = User::factory()->create(['email' => 'admin@example.test', 'password' => self::PASSWORD]);
        $this->admin->assignRole('admin');
    }

    /** @param  array<string, mixed>  $extra */
    private function signIn(string $password = self::PASSWORD, array $extra = []): TestResponse
    {
        return $this->postJson('/login', ['email' => 'admin@example.test', 'password' => $password, ...$extra]);
    }

    /** The next request reads the user from the session again, as a real one does. */
    private function nextRequest(): static
    {
        app('auth')->forgetGuards();

        return $this;
    }

    public function test_admin_sign_in_never_gives_a_remember_cookie(): void
    {
        $this->signIn(extra: ['remember' => true])->assertOk()->assertCookieMissing(Auth::guard('web')->getRecallerName());
    }

    public function test_a_remember_cookie_from_before_no_longer_signs_an_admin_in_but_still_does_for_a_supplier(): void
    {
        $supplier = User::factory()->create();
        $supplier->assignRole('supplier');

        foreach ([[$this->admin, false], [$supplier, true]] as [$user, $works]) {
            $user->forceFill(['remember_token' => $token = str_repeat('a', 60)])->save();
            $cookie = $user->id.'|'.$token.'|'.Auth::guard('web')->hashPasswordForCookie((string) $user->getAuthPassword());
            $response = $this->nextRequest()->withCredentials()->withCookie(Auth::guard('web')->getRecallerName(), $cookie)->getJson('/api/v1/me');
            $works ? $response->assertOk() : $response->assertUnauthorized();
        }
    }

    public function test_an_admin_is_signed_out_after_30_minutes_without_a_request(): void
    {
        $this->signIn()->assertOk();

        // Each request starts the 30 minutes again.
        foreach ([1, 2] as $_) {
            $this->travel(29)->minutes();
            $this->nextRequest()->getJson('/api/v1/admin/audit-logs')->assertOk();
        }

        $this->travel(30)->minutes();
        $this->nextRequest()->getJson('/api/v1/admin/audit-logs')->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');
        $this->nextRequest()->getJson('/api/v1/me')->assertUnauthorized();
    }

    public function test_an_idle_admin_opening_a_page_goes_to_sign_in_and_comes_back(): void
    {
        $this->signIn()->assertOk();
        $this->nextRequest()->get('/admin/users')->assertOk();

        $this->travel(31)->minutes();
        $this->nextRequest()->followingRedirects()->get('/admin/users')->assertOk()
            ->assertInertia(fn ($page) => $page->component('admin/login')->url('/admin/login?redirect=%2Fadmin%2Fusers'));
    }

    public function test_signing_in_again_over_an_idle_session_starts_a_new_30_minutes(): void
    {
        $this->signIn()->assertOk();
        $this->nextRequest()->getJson('/api/v1/me')->assertOk();

        $this->travel(40)->minutes();
        $this->nextRequest()->signIn()->assertOk();
        $this->nextRequest()->getJson('/api/v1/me')->assertOk();
    }

    public function test_the_30_minutes_start_at_sign_in(): void
    {
        $this->signIn()->assertOk();

        $this->travel(31)->minutes();
        $this->nextRequest()->getJson('/api/v1/me')->assertUnauthorized();
    }

    public function test_suppliers_and_customers_have_no_idle_limit(): void
    {
        foreach (['supplier', 'customer'] as $role) {
            $user = User::factory()->create();
            $user->assignRole($role);
            $this->actingAs($user)->getJson('/api/v1/me')->assertOk();
            $this->travel(60)->minutes();
            $this->getJson('/api/v1/me')->assertOk();
        }
    }

    public function test_wrong_passwords_are_capped_per_account_across_addresses(): void
    {
        $from = fn (int $n) => $this->withServerVariables(['REMOTE_ADDR' => "203.0.113.{$n}"]);

        foreach (range(1, 10) as $n) {
            $from($n)->signIn('wrong-password')->assertUnprocessable();
        }
        $from(11)->signIn()->assertTooManyRequests()->assertHeader('Retry-After');
        // Another account is not affected.
        $from(12)->postJson('/login', ['email' => 'other@example.test', 'password' => 'wrong-password'])->assertUnprocessable();

        $this->travel(15)->minutes();
        $from(13)->signIn()->assertOk();
    }

    /** Ten strangers use up the limit of the account. */
    private function lockAccount(): void
    {
        foreach (range(1, 10) as $n) {
            $this->at("203.0.113.{$n}")->signIn('wrong-password')->assertUnprocessable();
        }
    }

    private function at(string $address): static
    {
        return $this->nextRequest()->withServerVariables(['REMOTE_ADDR' => $address]);
    }

    /** The cookie a browser keeps after this answer. */
    private function device(TestResponse $response): string
    {
        return (string) $response->assertCookie(KnownAdminDevice::COOKIE)->getCookie(KnownAdminDevice::COOKIE)->getValue();
    }

    private function signInFrom(string $address, string $device, string $password = self::PASSWORD): TestResponse
    {
        $response = $this->at($address)->withCredentials()->withCookie(KnownAdminDevice::COOKIE, $device)->signIn($password);
        $this->defaultCookies = [];

        return $response;
    }

    public function test_strangers_cannot_lock_an_admin_out_of_a_browser_used_before(): void
    {
        $device = $this->device($this->at('198.51.100.1')->signIn());
        $this->lockAccount();

        $this->at('198.51.100.2')->signIn()->assertTooManyRequests();
        $this->signInFrom('198.51.100.3', 'made-up')->assertTooManyRequests();
        $this->signInFrom('198.51.100.4', $this->admin->id.'|x|y')->assertTooManyRequests();
        $this->signInFrom('198.51.100.5', $device)->assertOk();
    }

    public function test_a_known_browser_still_needs_the_password_and_has_its_own_limit(): void
    {
        $device = $this->device($this->at('198.51.100.1')->signIn());
        foreach (range(1, 10) as $n) {
            $this->signInFrom("203.0.113.{$n}", $device, 'wrong-password')->assertUnprocessable();
        }
        $this->signInFrom('203.0.113.20', $device)->assertTooManyRequests();
        // The other way round too: a stolen cookie does not lock the admin out elsewhere.
        $this->at('198.51.100.2')->signIn()->assertOk();
    }

    public function test_a_known_browser_counts_for_its_own_admin_only(): void
    {
        $other = User::factory()->create(['email' => 'other@example.test', 'password' => self::PASSWORD]);
        $other->assignRole('admin');
        $device = $this->device($this->at('198.51.100.1')->postJson('/login', ['email' => 'other@example.test', 'password' => self::PASSWORD])->assertOk());
        $this->lockAccount();

        $this->signInFrom('198.51.100.2', $device)->assertTooManyRequests();
    }

    public function test_a_password_reset_opens_a_locked_account_on_a_new_device_and_forgets_the_old_ones(): void
    {
        $old = $this->device($this->at('198.51.100.1')->signIn());
        $this->lockAccount();

        $new = $this->device($this->at('198.51.100.2')->postJson('/reset-password', [
            'token' => Password::createToken($this->admin), 'email' => 'admin@example.test',
            'password' => 'a-brand-new-password', 'password_confirmation' => 'a-brand-new-password',
        ])->assertOk());

        $this->signInFrom('198.51.100.3', $old, 'a-brand-new-password')->assertTooManyRequests();
        $this->signInFrom('198.51.100.4', $new, 'a-brand-new-password')->assertOk();
    }

    public function test_only_admins_get_the_device_cookie(): void
    {
        $this->at('198.51.100.1')->signIn('wrong-password')->assertCookieMissing(KnownAdminDevice::COOKIE);
        $customer = User::factory()->create(['email' => 'customer@example.test']);
        $customer->assignRole('customer');
        $this->at('198.51.100.2')->postJson('/reset-password', [
            'token' => Password::createToken($customer), 'email' => 'customer@example.test',
            'password' => 'a-brand-new-password', 'password_confirmation' => 'a-brand-new-password',
        ])->assertOk()->assertCookieMissing(KnownAdminDevice::COOKIE);
    }

    public function test_admin_sign_ins_and_wrong_passwords_are_in_the_audit_log(): void
    {
        $log = fn (): array => AuditLog::query()->where('action', 'like', 'admin.sign%')->pluck('action')->countBy()->all();
        $this->signIn()->assertOk();
        $this->assertSame(['admin.signed_in' => 1], $log());
        $this->assertSame($this->admin->id, AuditLog::where('action', 'admin.signed_in')->sole()->actor_user_id);

        // Not an admin, or no account at all: nothing about them is written down.
        $customer = User::factory()->create(['email' => 'customer@example.test', 'password' => self::PASSWORD]);
        $customer->assignRole('customer');
        foreach (['customer@example.test', 'nobody@example.test'] as $email) {
            $this->nextRequest()->withServerVariables(['REMOTE_ADDR' => '198.51.100.9'])->postJson('/login', ['email' => $email, 'password' => 'wrong-password'])->assertUnprocessable();
        }
        foreach (range(1, 12) as $n) {
            $this->nextRequest()->withServerVariables(['REMOTE_ADDR' => "203.0.113.{$n}"])->signIn('wrong-password');
        }
        $this->assertEquals(['admin.signed_in' => 1, 'admin.sign_in_failed' => 10, 'admin.sign_in_failed_10_times' => 1], $log());
        $failed = AuditLog::where('action', 'admin.sign_in_failed')->first();
        $this->assertSame([$this->admin->id, null, null], [(int) $failed->auditable_id, $failed->actor_user_id, $failed->changes]);
    }

    public function test_successful_sign_ins_do_not_use_up_the_account_limit(): void
    {
        foreach (range(1, 11) as $n) {
            $this->withServerVariables(['REMOTE_ADDR' => "203.0.113.{$n}"])->signIn()->assertOk();
        }
    }

    public function test_a_password_reset_ends_every_open_session_of_that_admin(): void
    {
        $this->signIn()->assertOk();
        $this->nextRequest()->getJson('/api/v1/me')->assertOk();
        $elsewhere = session()->all();
        session()->flush();

        // Reset from another browser, which is not signed in.
        $this->nextRequest()->postJson('/reset-password', [
            'token' => Password::createToken($this->admin), 'email' => 'admin@example.test',
            'password' => 'a-brand-new-password', 'password_confirmation' => 'a-brand-new-password',
        ])->assertOk();
        $this->signIn('a-brand-new-password')->assertOk();
        $this->nextRequest()->getJson('/api/v1/me')->assertOk();

        // The old session, opening a page first or calling the API first.
        session()->flush();
        session()->put($elsewhere);
        $this->nextRequest()->get('/admin/users')->assertRedirect('/admin/users');
        $this->nextRequest()->get('/admin/users')->assertRedirect('/admin/login?redirect=%2Fadmin%2Fusers');
        session()->flush();
        session()->put($elsewhere);
        $this->nextRequest()->getJson('/api/v1/admin/audit-logs')->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');
    }

    public function test_a_new_password_needs_12_characters(): void
    {
        $reset = fn (string $password) => $this->postJson('/reset-password', [
            'token' => Password::createToken($this->admin), 'email' => 'admin@example.test', 'password' => $password, 'password_confirmation' => $password,
        ]);

        $reset('elevenchars')->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['password']]]);
        $reset('twelve-chars')->assertOk();
    }
}
