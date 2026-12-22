<?php

namespace Tests\Feature\Api;

use App\Models\AuditLog;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Testing\TestResponse;
use PragmaRX\Google2FA\Google2FA;
use Tests\TestCase;

class AdminTwoFactorApiTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'correct-horse-battery';

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->withHeaders(['Origin' => 'http://localhost:5173', 'Referer' => 'http://localhost:5173/']);
        $this->admin = User::factory()->create(['email' => 'admin@example.test', 'password' => self::PASSWORD]);
        $this->admin->assignRole('admin');
    }

    private function login(): TestResponse
    {
        return $this->postJson('/api/v1/auth/login', ['email' => 'admin@example.test', 'password' => self::PASSWORD]);
    }

    private function currentCode(string $secret): string
    {
        return (new Google2FA)->getCurrentOtp($secret);
    }

    /** @return list<string> recovery codes */
    private function enableTwoFactor(): array
    {
        $this->login()->assertOk();
        $secret = $this->postJson('/api/v1/admin/two-factor')->assertOk()->json('data.secret');
        $codes = $this->postJson('/api/v1/admin/two-factor/confirm', ['code' => $this->currentCode($secret)])->assertOk()->json('data.recovery_codes');
        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        Auth::forgetGuards();

        return $codes;
    }

    public function test_admin_sets_up_two_factor_with_an_authenticator_code_and_gets_recovery_codes(): void
    {
        $this->login()->assertOk()->assertJsonPath('data.two_factor_enabled', false);

        $setup = $this->postJson('/api/v1/admin/two-factor')->assertOk();
        $this->assertStringStartsWith('otpauth://totp/foreventsPh:admin%40example.test?secret=', $setup->json('data.otpauth_url'));

        $this->postJson('/api/v1/admin/two-factor/confirm', ['code' => '000000'])
            ->assertUnprocessable()->assertJsonPath('error.details.code.0', 'That code is not valid. Enter the 6-digit code your authenticator app shows now.');

        $codes = $this->postJson('/api/v1/admin/two-factor/confirm', ['code' => $this->currentCode($setup->json('data.secret'))])
            ->assertOk()->json('data.recovery_codes');

        $this->assertCount(8, $codes);
        $this->getJson('/api/v1/me')->assertJsonPath('data.two_factor_enabled', true);
        $this->assertNotNull($this->admin->fresh()->two_factor_confirmed_at);
        $this->assertTrue(AuditLog::where('action', 'admin.two_factor.enabled')->exists());
        $this->assertStringNotContainsString($setup->json('data.secret'), json_encode($this->getJson('/api/v1/me')->json()));
    }

    public function test_sign_in_asks_for_a_code_and_only_completes_with_a_valid_one(): void
    {
        $this->enableTwoFactor();
        $secret = $this->admin->fresh()->two_factor_secret;

        $this->login()->assertOk()->assertExactJson(['data' => ['two_factor_required' => true]]);
        $this->getJson('/api/v1/me')->assertUnauthorized();

        $this->postJson('/api/v1/auth/two-factor-challenge', ['code' => '123456'])->assertUnprocessable();
        $this->getJson('/api/v1/me')->assertUnauthorized();

        $this->postJson('/api/v1/auth/two-factor-challenge', ['code' => $this->currentCode($secret)])
            ->assertOk()->assertJsonPath('data.id', $this->admin->ulid);
        $this->getJson('/api/v1/me')->assertOk();
    }

    public function test_a_recovery_code_works_once(): void
    {
        $codes = $this->enableTwoFactor();

        $this->login()->assertJsonPath('data.two_factor_required', true);
        $this->postJson('/api/v1/auth/two-factor-challenge', ['code' => strtoupper($codes[0])])->assertOk();
        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        Auth::forgetGuards();

        $this->login()->assertJsonPath('data.two_factor_required', true);
        $this->postJson('/api/v1/auth/two-factor-challenge', ['code' => $codes[0]])->assertUnprocessable();
        $this->assertTrue(AuditLog::where('action', 'admin.two_factor.recovery_code_used')->exists());
    }

    public function test_the_challenge_needs_a_recent_password_step(): void
    {
        $this->enableTwoFactor();

        $this->postJson('/api/v1/auth/two-factor-challenge', ['code' => '123456'])
            ->assertUnprocessable()->assertJsonPath('error.details.code.0', 'Your sign-in expired. Enter your email and password again.');

        $this->login()->assertJsonPath('data.two_factor_required', true);
        $this->travel(6)->minutes();
        $this->postJson('/api/v1/auth/two-factor-challenge', ['code' => $this->currentCode($this->admin->fresh()->two_factor_secret)])
            ->assertUnprocessable()->assertJsonPath('error.details.code.0', 'Your sign-in expired. Enter your email and password again.');
    }

    public function test_when_required_admin_features_are_blocked_until_setup(): void
    {
        config(['auth.admin_two_factor_required' => true]);

        $this->login()->assertOk()->assertJsonPath('data.two_factor_setup_required', true);
        $this->getJson('/api/v1/admin/categories')->assertForbidden()->assertJsonPath('error.code', 'TWO_FACTOR_SETUP_REQUIRED');

        $secret = $this->postJson('/api/v1/admin/two-factor')->assertOk()->json('data.secret');
        $this->postJson('/api/v1/admin/two-factor/confirm', ['code' => $this->currentCode($secret)])->assertOk();

        $this->getJson('/api/v1/admin/categories')->assertOk();
        $this->getJson('/api/v1/me')->assertJsonPath('data.two_factor_setup_required', false);
    }

    public function test_setup_is_for_admins_only_and_cannot_overwrite_an_enabled_secret(): void
    {
        $this->postJson('/api/v1/admin/two-factor')->assertUnauthorized();

        $this->enableTwoFactor();
        $this->login();
        $this->postJson('/api/v1/auth/two-factor-challenge', ['code' => $this->currentCode($this->admin->fresh()->two_factor_secret)])->assertOk();
        $this->postJson('/api/v1/admin/two-factor')->assertUnprocessable();
    }

    public function test_reset_command_turns_two_factor_off_for_a_locked_out_admin(): void
    {
        $this->enableTwoFactor();

        $this->artisan('app:reset-admin-two-factor', ['email' => 'ADMIN@example.test'])->assertSuccessful();
        $this->artisan('app:reset-admin-two-factor', ['email' => 'nobody@example.test'])->assertFailed();

        $this->assertNull($this->admin->fresh()->two_factor_confirmed_at);
        $this->login()->assertOk()->assertJsonPath('data.two_factor_enabled', false);
        $this->assertTrue(AuditLog::where('action', 'admin.two_factor.reset')->exists());
    }
}
