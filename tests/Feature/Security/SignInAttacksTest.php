<?php

namespace Tests\Feature\Security;

use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\User;
use App\Support\Auth\KnownAdminDevice;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Session;
use Illuminate\Testing\TestResponse;
use PragmaRX\Google2FA\Google2FA;
use Tests\TestCase;

/** Attacks on the admin password and code steps. */
class SignInAttacksTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'correct-horse-battery';

    private const SECRET = 'JBSWY3DPEHPK3PXP';

    private const EMAIL = 'kiko@example.test';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
    }

    private function user(string $role, bool $twoFactor = false, string $email = self::EMAIL): User
    {
        $factory = $twoFactor ? User::factory()->withTwoFactor(self::SECRET) : User::factory();
        $user = $factory->create(['email' => $email, 'password' => self::PASSWORD]);
        $user->assignRole($role);

        return $user;
    }

    private function fromIp(string $address): static
    {
        app('auth')->forgetGuards();

        return $this->withServerVariables(['REMOTE_ADDR' => $address]);
    }

    private function password(string $address, string $password = self::PASSWORD, string $email = self::EMAIL): TestResponse
    {
        return $this->fromIp($address)->postJson('/login', ['email' => $email, 'password' => $password]);
    }

    private function logged(string $action): int
    {
        return AuditLog::query()->where('action', $action)->count();
    }

    private function code(): string
    {
        return (new Google2FA)->getCurrentOtp(self::SECRET);
    }

    public function test_wrong_passwords_sent_as_a_plain_form_count_for_the_account(): void
    {
        $this->user('admin');
        foreach (range(1, 12) as $n) {
            $this->fromIp("203.0.113.{$n}")->post('/login', ['email' => self::EMAIL, 'password' => 'wrong-password']);
        }

        $this->assertLessThanOrEqual(10, $this->logged('admin.sign_in_failed'), 'passwords checked');
        $this->password('203.0.113.50')->assertTooManyRequests();
    }

    public function test_wrong_codes_sent_as_a_plain_form_count_for_the_account(): void
    {
        $this->user('super_admin', twoFactor: true);
        $this->password('203.0.113.1')->assertOk();
        foreach (range(1, 15) as $n) {
            $this->fromIp('203.0.113.1')->post('/two-factor-challenge', ['code' => '000000']);
        }

        $this->assertLessThanOrEqual(10, $this->logged('admin.two_factor.failed'), 'codes checked');
        $this->fromIp('203.0.113.2')->postJson('/two-factor-challenge', ['code' => $this->code()])->assertTooManyRequests();
    }

    public function test_wrong_codes_count_for_the_admin_also_when_another_account_is_signed_in(): void
    {
        $this->user('super_admin', twoFactor: true);
        foreach ([1, 2] as $n) {
            Session::flush();
            app('auth')->forgetGuards();
            Auth::guard('web')->login($this->user('customer', email: "customer{$n}@example.test"));
            foreach (range(1, 6) as $_) {
                $this->password("203.0.113.{$n}{$_}")->assertOk();
                $this->fromIp("203.0.113.{$n}{$_}")->postJson('/two-factor-challenge', ['code' => '000000']);
            }
        }

        $this->assertLessThanOrEqual(10, $this->logged('admin.two_factor.failed'), 'codes checked');
        $this->fromIp('203.0.113.99')->postJson('/two-factor-challenge', ['code' => $this->code()])->assertTooManyRequests();
    }

    public function test_look_alike_letters_in_the_email_share_the_account_limit(): void
    {
        $this->user('admin');
        foreach (range(1, 10) as $n) {
            $this->password("203.0.113.{$n}", 'wrong-password')->assertUnprocessable();
        }

        foreach ([self::EMAIL, ' KIKO@Example.test ', "\u{212A}iko@example.test", "ki\u{212A}o@example.test", "\u{200B}kiko@example.test"] as $n => $email) {
            $this->assertSame(429, $this->password("198.51.100.{$n}", self::PASSWORD, $email)->status(), "spelling {$n}");
        }
    }

    public function test_a_forwarded_address_header_gives_no_new_tries(): void
    {
        $this->user('admin');
        foreach (range(1, 5) as $n) {
            $this->fromIp('203.0.113.1')->withHeader('X-Forwarded-For', "198.51.100.{$n}")->postJson('/login', ['email' => self::EMAIL, 'password' => 'wrong-password'])->assertUnprocessable();
        }
        $this->fromIp('203.0.113.1')->withHeader('X-Forwarded-For', '198.51.100.9')->postJson('/login', ['email' => self::EMAIL, 'password' => self::PASSWORD])->assertTooManyRequests();
    }

    public function test_signing_out_ends_the_other_sessions_of_an_admin(): void
    {
        $this->user('admin');
        $this->password('203.0.113.1')->assertOk();
        $this->fromIp('203.0.113.1')->getJson('/api/v1/admin/audit-logs')->assertOk();
        $stolen = Session::all();
        Session::flush();

        $this->password('203.0.113.2')->assertOk();
        $this->fromIp('203.0.113.2')->postJson('/logout')->assertNoContent();

        Session::flush();
        $this->withSession($stolen)->fromIp('203.0.113.3')->getJson('/api/v1/admin/audit-logs')->assertUnauthorized();
    }

    public function test_a_session_from_before_a_suspension_does_not_come_back_with_the_account(): void
    {
        $admin = $this->user('admin');
        $root = $this->user('super_admin', twoFactor: true, email: 'root@example.test');
        $this->password('203.0.113.1')->assertOk();
        $stolen = Session::all();
        Session::flush();

        app('auth')->forgetGuards();
        $this->actingAs($root);
        $this->postJson("/api/v1/admin/users/{$admin->ulid}/suspend", ['reason' => 'Stolen laptop'])->assertOk();
        $this->postJson("/api/v1/admin/users/{$admin->ulid}/reinstate", ['reason' => 'All clear again'])->assertOk();
        $this->assertSame(UserStatus::Active, $admin->fresh()->status);

        Session::flush();
        $this->withSession($stolen)->fromIp('203.0.113.3')->getJson('/api/v1/admin/audit-logs')->assertUnauthorized();
    }

    public function test_a_sign_in_gets_a_new_session_id(): void
    {
        $this->user('super_admin', twoFactor: true);
        Session::start();
        $planted = Session::getId();
        $this->password('203.0.113.1')->assertOk();
        $this->fromIp('203.0.113.1')->postJson('/two-factor-challenge', ['code' => $this->code()])->assertOk();

        $this->assertNotSame($planted, Session::getId());
    }

    public function test_a_password_reset_does_not_skip_the_code(): void
    {
        $root = $this->user('super_admin', twoFactor: true);
        $this->fromIp('203.0.113.1')->postJson('/reset-password', [
            'token' => Password::createToken($root), 'email' => self::EMAIL, 'password' => 'a-brand-new-password', 'password_confirmation' => 'a-brand-new-password',
        ])->assertOk();
        $this->fromIp('203.0.113.1')->getJson('/api/v1/me')->assertUnauthorized();
        $this->password('203.0.113.1', 'a-brand-new-password')->assertOk()->assertExactJson(['two_factor' => true]);
        $this->fromIp('203.0.113.1')->getJson('/api/v1/me')->assertUnauthorized();
    }

    public function test_an_expired_reset_link_is_refused(): void
    {
        $admin = $this->user('admin');
        $token = Password::createToken($admin);
        $this->travel(61)->minutes();
        $this->fromIp('203.0.113.1')->postJson('/reset-password', [
            'token' => $token, 'email' => self::EMAIL, 'password' => 'a-brand-new-password', 'password_confirmation' => 'a-brand-new-password',
        ])->assertUnprocessable();
    }

    public function test_new_reset_links_give_no_new_code_tries(): void
    {
        $root = $this->user('super_admin', twoFactor: true);
        foreach ([1, 2] as $round) {
            $response = $this->fromIp("203.0.113.{$round}")->postJson('/reset-password', [
                'token' => Password::createToken($root->fresh()), 'email' => self::EMAIL, 'password' => self::PASSWORD.$round, 'password_confirmation' => self::PASSWORD.$round,
            ])->assertOk();
            $this->withCredentials()->withCookie(KnownAdminDevice::COOKIE, $response->getCookie(KnownAdminDevice::COOKIE)->getValue());
            $this->password("203.0.113.{$round}", self::PASSWORD.$round)->assertOk();
            foreach (range(1, 8) as $_) {
                $this->fromIp("203.0.113.{$round}")->postJson('/two-factor-challenge', ['code' => '000000']);
            }
        }

        $this->assertLessThanOrEqual(10, $this->logged('admin.two_factor.failed'), 'codes checked');
    }

    public function test_a_mail_server_that_is_down_does_not_show_which_emails_have_an_account(): void
    {
        $this->user('admin');
        config(['queue.default' => 'database', 'mail.default' => 'smtp', 'mail.mailers.smtp.host' => '127.0.0.1', 'mail.mailers.smtp.port' => 1]);
        $known = $this->fromIp('203.0.113.1')->postJson('/forgot-password', ['email' => self::EMAIL])->status();
        $unknown = $this->fromIp('203.0.113.1')->postJson('/forgot-password', ['email' => 'nobody@example.test'])->status();

        $this->assertSame($unknown, $known);
    }
}
