<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\Supplier;
use App\Models\User;
use App\Notifications\ResetAdminPassword;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory as HttpFactory;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'correct-horse-battery';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, ConsentTextSeeder::class]);

        // Same-origin requests, so Sanctum treats them as stateful (session + CSRF).
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
    }

    private const CLIENT_ID = 'test-client.apps.googleusercontent.com';

    /**
     * Fakes Google's tokeninfo endpoint with the given claims.
     *
     * @param  array<string, mixed>  $overrides
     */
    private function fakeGoogle(array $overrides = [], int $status = 200): void
    {
        config(['services.google.client_id' => self::CLIENT_ID]);
        Http::swap(new HttpFactory); // drop earlier stubs: the first matching stub wins
        Http::fake(['oauth2.googleapis.com/*' => Http::response(array_merge([
            'iss' => 'https://accounts.google.com',
            'aud' => self::CLIENT_ID,
            'sub' => '1234567890',
            'email' => 'Ana@Example.test',
            'email_verified' => 'true',
            'name' => 'Ana Reyes',
            'exp' => (string) (time() + 3600),
        ], $overrides), $status)]);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function signUp(array $overrides = []): array
    {
        return array_merge(['credential' => 'google-id-token', 'business_name' => 'Lens & Light Studio', 'accept_terms' => true], $overrides);
    }

    private function adminUser(array $attributes = []): User
    {
        $user = User::factory()->create(array_merge(['password' => self::PASSWORD], $attributes));
        $user->assignRole('admin');

        return $user;
    }

    private function supplierUser(array $attributes = []): User
    {
        $user = User::factory()->create(array_merge(['password' => self::PASSWORD], $attributes));
        $user->assignRole('supplier');

        return $user;
    }

    public function test_first_google_sign_in_asks_for_the_business_then_creates_account_business_and_membership(): void
    {
        Notification::fake();
        $this->fakeGoogle();

        $this->postJson('/api/v1/auth/google', ['credential' => 'google-id-token'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'REGISTRATION_REQUIRED')
            ->assertJsonPath('error.details.email', 'ana@example.test');
        $this->assertSame(0, User::count());

        $response = $this->postJson('/api/v1/auth/google', $this->signUp())
            ->assertCreated()
            ->assertJsonPath('data.email', 'ana@example.test')
            ->assertJsonPath('data.name', 'Ana Reyes')
            ->assertJsonPath('data.email_verified', true)
            ->assertJsonPath('data.roles', ['supplier'])
            ->assertJsonPath('data.suppliers.0.name', 'Lens & Light Studio')
            ->assertJsonPath('data.suppliers.0.slug', 'lens-light-studio')
            ->assertJsonPath('data.suppliers.0.status', 'draft')
            ->assertJsonPath('data.suppliers.0.role', 'owner');

        $user = User::sole();
        $this->assertSame($user->ulid, $response->json('data.id'));
        $this->assertSame('1234567890', $user->google_id);
        $this->assertNull($user->password);

        $supplier = Supplier::sole();
        $this->assertSame(SupplierStatus::Draft, $supplier->status);
        $this->assertSame($user->id, $supplier->created_by_user_id);
        $this->assertSame(SupplierMemberRole::Owner, $supplier->members()->sole()->pivot->role);

        Notification::assertNothingSent();
        $this->assertTrue(AuditLog::where('action', 'account.registered')->where('actor_user_id', $user->id)->exists());
        $this->getJson('/api/v1/me')->assertOk()->assertJsonPath('data.id', $user->ulid);
    }

    public function test_returning_google_user_signs_in_without_creating_anything(): void
    {
        $this->fakeGoogle();
        $this->postJson('/api/v1/auth/google', $this->signUp())->assertCreated();
        $this->postJson('/logout')->assertNoContent();
        app('auth')->forgetGuards();

        $this->postJson('/api/v1/auth/google', ['credential' => 'google-id-token', 'business_name' => 'Other'])
            ->assertOk()->assertJsonPath('data.suppliers.0.name', 'Lens & Light Studio');
        $this->assertSame(1, User::count());
        $this->assertSame(1, Supplier::count());
    }

    public function test_google_sign_in_never_opens_an_account_whose_email_only_looks_the_same(): void
    {
        $this->fakeGoogle();
        $this->supplierUser(['email' => 'ana@example.test', 'google_id' => null]);
        // MySQL ignores accents, so it answers "ána@" when asked for "ana@". SQLite does not; this stands in for it.
        User::retrieved(fn (User $user) => $user->setRawAttributes(['email' => 'ána@example.test'] + $user->getAttributes(), true));

        $this->postJson('/api/v1/auth/google', $this->signUp())->assertUnprocessable()
            ->assertJsonPath('error.details.credential.0', 'Another account has an email address that is almost the same. Contact foreventsPh support.');
        $this->assertGuest('web');
        $this->assertNull(User::toBase()->value('google_id'));
    }

    public function test_a_google_sign_in_is_remembered_for_30_days(): void
    {
        $this->fakeGoogle();
        $cookie = $this->postJson('/api/v1/auth/google', $this->signUp())->assertCreated()->getCookie(Auth::guard('web')->getRecallerName());

        $this->assertEqualsWithDelta(now()->addDays(30)->getTimestamp(), $cookie->getExpiresTime(), 60);
    }

    public function test_signing_out_ends_the_sign_in_on_every_device(): void
    {
        $this->fakeGoogle();
        $signIn = fn () => $this->postJson('/api/v1/auth/google', $this->signUp())->assertSuccessful();
        // Another device is the same account with another session.
        $onDevice = function (array $session) {
            app('auth')->forgetGuards();
            session()->flush();
            session()->put($session);

            return $this->getJson('/api/v1/me');
        };

        $signIn();
        $laptop = session()->all();
        $onDevice($laptop)->assertOk();

        $this->postJson('/logout')->assertNoContent();
        app('auth')->forgetGuards();
        $signIn();
        $phone = session()->all();

        $onDevice($laptop)->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');
        $onDevice($phone)->assertOk(); // ending the old session leaves the new sign-in alone
    }

    public function test_signing_in_again_over_an_ended_session_works_at_once(): void
    {
        $this->fakeGoogle();
        $signIn = fn () => $this->postJson('/api/v1/auth/google', $this->signUp())->assertSuccessful();
        $signIn();
        User::sole()->forceFill(['remember_token' => str_repeat('b', 60)])->save(); // signed out on another device
        app('auth')->forgetGuards();

        $signIn();
        app('auth')->forgetGuards();
        $this->getJson('/api/v1/me')->assertOk();
    }

    public function test_sign_up_never_grants_admin_roles_and_needs_consent(): void
    {
        $this->fakeGoogle();

        $this->postJson('/api/v1/auth/google', $this->signUp(['accept_terms' => false]))
            ->assertUnprocessable()->assertJsonPath('error.code', 'REGISTRATION_REQUIRED');

        $this->postJson('/api/v1/auth/google', $this->signUp(['role' => 'admin', 'roles' => ['super_admin']]))
            ->assertCreated()->assertJsonPath('data.roles', ['supplier']);
        $this->assertFalse(User::role(['admin', 'super_admin'])->exists());
    }

    public function test_invalid_google_tokens_are_rejected(): void
    {
        foreach ([
            [['aud' => 'someone-else'], 200],
            [['email_verified' => 'false'], 200],
            [['iss' => 'https://evil.example'], 200],
            [['exp' => (string) (time() - 10)], 200],
            [['error' => 'invalid_token'], 400],
        ] as [$claims, $status]) {
            $this->fakeGoogle($claims, $status);
            $this->postJson('/api/v1/auth/google', $this->signUp())
                ->assertUnauthorized()->assertJsonPath('error.code', 'GOOGLE_TOKEN_INVALID');
        }

        $this->assertSame(0, User::count());
    }

    public function test_admin_accounts_cannot_use_google_and_a_different_google_account_cannot_take_an_email(): void
    {
        $this->adminUser(['email' => 'ana@example.test']);
        $this->fakeGoogle();
        $this->postJson('/api/v1/auth/google', $this->signUp())
            ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['credential']]]);
        $this->assertGuest('web');

        $supplier = $this->supplierUser(['email' => 'owner@example.test']);
        $supplier->forceFill(['google_id' => 'original-sub'])->save();
        $this->fakeGoogle(['email' => 'owner@example.test', 'sub' => 'another-sub']);
        $this->postJson('/api/v1/auth/google', $this->signUp())
            ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['credential']]]);
        $this->assertGuest('web');
    }

    public function test_business_slugs_are_unique(): void
    {
        $this->fakeGoogle();
        $this->postJson('/api/v1/auth/google', $this->signUp())->assertCreated();
        $this->postJson('/logout')->assertNoContent();
        app('auth')->forgetGuards();

        $this->fakeGoogle(['sub' => '999', 'email' => 'second@example.test']);
        $this->postJson('/api/v1/auth/google', $this->signUp())
            ->assertCreated()->assertJsonPath('data.suppliers.0.slug', 'lens-light-studio-2');
    }

    public function test_suppliers_cannot_use_password_sign_in(): void
    {
        $this->supplierUser(['email' => 'owner@example.test']);

        $this->postJson('/login', ['email' => 'owner@example.test', 'password' => self::PASSWORD])
            ->assertUnprocessable()->assertJsonPath('error.details.email.0', 'Suppliers sign in with Google.');
        $this->assertGuest('web');
    }

    public function test_login_returns_the_user_and_records_the_time(): void
    {
        $user = $this->adminUser(['email' => 'owner@example.test']);

        $this->postJson('/login', ['email' => ' Owner@Example.test ', 'password' => self::PASSWORD])
            ->assertOk()->assertJsonPath('data.id', $user->ulid);

        $this->assertNotNull($user->fresh()->last_login_at);
        $this->getJson('/api/v1/me')->assertOk();
    }

    public function test_wrong_password_is_rejected_and_the_sixth_attempt_is_throttled(): void
    {
        $this->adminUser(['email' => 'owner@example.test']);

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/login', ['email' => 'owner@example.test', 'password' => 'wrong-password'])
                ->assertUnprocessable()
                ->assertJsonPath('error.details.email.0', 'These credentials do not match our records.');
        }

        $this->postJson('/login', ['email' => 'owner@example.test', 'password' => self::PASSWORD])
            ->assertTooManyRequests()->assertJsonPath('error.code', 'RATE_LIMITED')->assertHeader('Retry-After');
    }

    public function test_suspended_accounts_cannot_sign_in_or_use_an_existing_session(): void
    {
        $user = $this->adminUser(['email' => 'owner@example.test']);
        $supplier = $this->supplierUser();
        $this->actingAs($supplier, 'web')->getJson('/api/v1/me')->assertOk();
        // As the admin's suspend action does: the new remember token ends "stay signed in" cookies.
        $supplier->forceFill(['status' => UserStatus::Suspended, 'remember_token' => str_repeat('b', 60)])->save();
        $this->getJson('/api/v1/me')->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_SUSPENDED');

        $user->forceFill(['status' => UserStatus::Suspended])->save();

        $this->postJson('/login', ['email' => 'owner@example.test', 'password' => self::PASSWORD])
            ->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_SUSPENDED');

        $this->actingAs($user->fresh(), 'web')->getJson('/api/v1/me')
            ->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_SUSPENDED');
    }

    public function test_logout_ends_the_session(): void
    {
        $user = $this->supplierUser();

        $this->actingAs($user, 'web')->postJson('/logout')->assertNoContent();
        app('auth')->forgetGuards();

        $this->getJson('/api/v1/me')->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');
    }

    public function test_me_requires_authentication_and_never_exposes_numeric_ids(): void
    {
        $this->getJson('/api/v1/me')->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');

        $user = $this->supplierUser();
        $data = $this->actingAs($user, 'web')->getJson('/api/v1/me')->assertOk()->json('data');

        $this->assertSame(['id', 'name', 'email', 'email_verified', 'mobile_number', 'interests', 'roles', 'suppliers'], array_keys($data));
        $this->assertSame($user->ulid, $data['id']);
    }

    public function test_forgot_password_gives_the_same_answer_for_unknown_emails_and_links_to_the_reset_page(): void
    {
        Notification::fake();
        $user = $this->supplierUser(['email' => 'owner@example.test']);

        $known = $this->postJson('/forgot-password', ['email' => 'owner@example.test'])->assertAccepted()->json();
        $unknown = $this->postJson('/forgot-password', ['email' => 'nobody@example.test'])->assertAccepted()->json();
        $this->assertSame($known, $unknown);

        Notification::assertSentTo($user, ResetAdminPassword::class, function (ResetAdminPassword $notification) use ($user) {
            $url = $notification->toMail($user)->actionUrl;

            return str_starts_with($url, url('/reset-password?token=')) && str_contains($url, 'email=owner%40example.test');
        });
    }

    public function test_password_reset_token_works_once(): void
    {
        $user = $this->adminUser(['email' => 'owner@example.test']);
        $token = Password::broker()->createToken($user);
        $payload = ['token' => $token, 'email' => 'owner@example.test', 'password' => 'a-brand-new-password', 'password_confirmation' => 'a-brand-new-password'];

        $this->postJson('/reset-password', $payload)->assertOk();
        $this->postJson('/reset-password', $payload)->assertUnprocessable();

        $this->postJson('/login', ['email' => 'owner@example.test', 'password' => 'a-brand-new-password'])->assertOk();
        $this->assertTrue(AuditLog::where('action', 'account.password_reset')->exists());
    }

    public function test_email_verification_link_goes_through_the_verify_page_and_verifies_once(): void
    {
        $user = $this->supplierUser(['email_verified_at' => null]);

        $mailUrl = (new VerifyEmail)->toMail($user)->actionUrl;
        $this->assertStringStartsWith(url('/verify-email?verify_url='), $mailUrl);
        parse_str((string) parse_url($mailUrl, PHP_URL_QUERY), $query);
        $apiUrl = $query['verify_url'];
        $this->assertStringStartsWith(url('/api/v1/auth/email/verify').'/'.$user->ulid.'/', $apiUrl);

        $this->getJson($apiUrl)->assertOk()->assertJsonPath('already_verified', false);
        $this->assertTrue($user->fresh()->hasVerifiedEmail());
        $this->getJson($apiUrl)->assertOk()->assertJsonPath('already_verified', true);
    }

    public function test_tampered_or_mismatched_verification_links_are_rejected(): void
    {
        $user = $this->supplierUser(['email_verified_at' => null]);
        $signed = URL::temporarySignedRoute('api.v1.auth.verification.verify', now()->addHour(), ['user' => $user->ulid, 'hash' => sha1('other@example.test')]);

        $this->getJson($signed)->assertForbidden();
        $this->getJson("/api/v1/auth/email/verify/{$user->ulid}/".sha1($user->email))->assertForbidden();
        $this->assertFalse($user->fresh()->hasVerifiedEmail());
    }

    public function test_verification_email_can_be_resent_when_signed_in(): void
    {
        Notification::fake();
        $user = $this->supplierUser(['email_verified_at' => null]);

        $this->actingAs($user, 'web')->postJson('/api/v1/auth/email/verification-notification')->assertAccepted();
        Notification::assertSentTo($user, VerifyEmail::class);

        $user->markEmailAsVerified();
        $this->postJson('/api/v1/auth/email/verification-notification')->assertOk();
    }

    public function test_reset_link_uses_the_configured_host_not_the_request_host(): void
    {
        Notification::fake();
        config(['app.url' => 'https://foreventsph.example']);
        $user = $this->adminUser(['email' => 'owner@example.test']);

        $this->postJson('http://evil.example/forgot-password', ['email' => 'owner@example.test'])->assertAccepted();

        Notification::assertSentTo($user, ResetAdminPassword::class, fn (ResetAdminPassword $notification) => str_starts_with($notification->toMail($user)->actionUrl, 'https://foreventsph.example/reset-password?token='));
    }

    public function test_accented_spellings_of_an_email_share_one_sign_in_limit(): void
    {
        $this->adminUser(['email' => 'owner@example.test']);

        foreach (['owner', 'ówner', 'òwner', 'ownér', 'ownèr'] as $name) {
            $this->postJson('/login', ['email' => $name.'@example.test', 'password' => 'wrong-password'])->assertUnprocessable();
        }
        $this->postJson('/login', ['email' => 'öwner@example.test', 'password' => self::PASSWORD])->assertTooManyRequests();
    }

    public function test_one_address_cannot_try_many_emails(): void
    {
        for ($i = 0; $i < 20; $i++) {
            $this->postJson('/login', ['email' => "person{$i}@example.test", 'password' => 'wrong-password'])->assertUnprocessable();
        }
        $this->postJson('/login', ['email' => 'person20@example.test', 'password' => 'wrong-password'])->assertTooManyRequests();
    }

    public function test_customers_cannot_use_password_sign_in(): void
    {
        $user = User::factory()->create(['email' => 'customer@example.test', 'password' => self::PASSWORD]);
        $user->assignRole('customer');

        $this->postJson('/login', ['email' => 'customer@example.test', 'password' => self::PASSWORD])
            ->assertUnprocessable()->assertJsonPath('error.details.email.0', 'This account signs in with Google.');
        $this->assertGuest('web');
    }

    public function test_google_not_answering_is_a_clear_503_not_an_error_page(): void
    {
        $this->fakeGoogle(status: 502);
        $this->postJson('/api/v1/auth/google', $this->signUp())->assertStatus(503)->assertJsonPath('error.code', 'GOOGLE_UNAVAILABLE');

        Http::swap(new HttpFactory);
        Http::fake(fn () => throw new ConnectionException('cURL error 28'));
        $this->postJson('/api/v1/auth/google', $this->signUp())->assertStatus(503)->assertJsonPath('error.code', 'GOOGLE_UNAVAILABLE');
    }

    public function test_one_address_cannot_send_reset_mail_to_many_accounts(): void
    {
        foreach (range(1, 20) as $n) {
            $this->postJson('/forgot-password', ['email' => "person{$n}@example.test"])->assertAccepted();
        }
        $this->postJson('/forgot-password', ['email' => 'person21@example.test'])->assertTooManyRequests();
    }
}
