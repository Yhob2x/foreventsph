<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\Supplier;
use App\Models\User;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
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

        // Requests come from the SPA origin, so Sanctum treats them as stateful (session + CSRF).
        $this->withHeaders(['Origin' => 'http://localhost:5173', 'Referer' => 'http://localhost:5173/']);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function registration(array $overrides = []): array
    {
        return array_merge([
            'account_type' => 'supplier',
            'name' => 'Ana Reyes',
            'email' => 'Ana@Example.test',
            'password' => self::PASSWORD,
            'password_confirmation' => self::PASSWORD,
            'business_name' => 'Lens & Light Studio',
            'accept_terms' => true,
        ], $overrides);
    }

    private function supplierUser(array $attributes = []): User
    {
        $user = User::factory()->create(array_merge(['password' => self::PASSWORD], $attributes));
        $user->assignRole('supplier');

        return $user;
    }

    public function test_supplier_registration_creates_account_draft_business_and_owner_membership(): void
    {
        Notification::fake();

        $response = $this->postJson('/api/v1/auth/register', $this->registration())
            ->assertCreated()
            ->assertJsonPath('data.email', 'ana@example.test')
            ->assertJsonPath('data.email_verified', false)
            ->assertJsonPath('data.roles', ['supplier'])
            ->assertJsonPath('data.suppliers.0.name', 'Lens & Light Studio')
            ->assertJsonPath('data.suppliers.0.slug', 'lens-light-studio')
            ->assertJsonPath('data.suppliers.0.status', 'draft')
            ->assertJsonPath('data.suppliers.0.role', 'owner');

        $user = User::where('email', 'ana@example.test')->sole();
        $this->assertSame($user->ulid, $response->json('data.id'));
        $this->assertArrayNotHasKey('password', $response->json('data'));

        $supplier = Supplier::sole();
        $this->assertSame(SupplierStatus::Draft, $supplier->status);
        $this->assertSame($user->id, $supplier->created_by_user_id);
        $this->assertSame(SupplierMemberRole::Owner, $supplier->members()->sole()->pivot->role);

        Notification::assertSentTo($user, VerifyEmail::class);
        $this->assertTrue(AuditLog::where('action', 'account.registered')->where('actor_user_id', $user->id)->exists());

        // Signed in right away.
        $this->getJson('/api/v1/me')->assertOk()->assertJsonPath('data.id', $user->ulid);
    }

    public function test_registration_never_grants_admin_roles(): void
    {
        $this->postJson('/api/v1/auth/register', $this->registration(['account_type' => 'admin']))
            ->assertUnprocessable()->assertJsonPath('error.code', 'VALIDATION_ERROR')
            ->assertJsonStructure(['error' => ['details' => ['account_type']]]);

        $this->postJson('/api/v1/auth/register', $this->registration(['role' => 'admin', 'roles' => ['super_admin']]))
            ->assertCreated()->assertJsonPath('data.roles', ['supplier']);

        $this->assertFalse(User::role(['admin', 'super_admin'])->exists());
    }

    public function test_customer_accounts_are_not_open_until_phase_2(): void
    {
        $this->postJson('/api/v1/auth/register', $this->registration(['account_type' => 'customer']))
            ->assertUnprocessable()
            ->assertJsonPath('error.details.account_type.0', 'Only supplier accounts can be created right now.');
    }

    public function test_registration_validates_input(): void
    {
        $this->supplierUser(['email' => 'taken@example.test']);

        $this->postJson('/api/v1/auth/register', $this->registration([
            'email' => 'TAKEN@example.test',
            'password' => 'short',
            'password_confirmation' => 'different',
            'business_name' => '',
            'accept_terms' => false,
        ]))->assertUnprocessable()->assertJsonStructure(['error' => ['details' => [
            'email', 'password', 'business_name', 'accept_terms',
        ]]]);

        $this->assertSame(0, Supplier::count());
    }

    public function test_business_slugs_are_unique(): void
    {
        $this->postJson('/api/v1/auth/register', $this->registration())->assertCreated();
        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        app('auth')->forgetGuards();

        $this->postJson('/api/v1/auth/register', $this->registration(['email' => 'second@example.test']))
            ->assertCreated()->assertJsonPath('data.suppliers.0.slug', 'lens-light-studio-2');
    }

    public function test_login_returns_the_user_and_records_the_time(): void
    {
        $user = $this->supplierUser(['email' => 'owner@example.test']);

        $this->postJson('/api/v1/auth/login', ['email' => ' Owner@Example.test ', 'password' => self::PASSWORD])
            ->assertOk()->assertJsonPath('data.id', $user->ulid);

        $this->assertNotNull($user->fresh()->last_login_at);
        $this->getJson('/api/v1/me')->assertOk();
    }

    public function test_wrong_password_is_rejected_and_the_sixth_attempt_is_throttled(): void
    {
        $this->supplierUser(['email' => 'owner@example.test']);

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/login', ['email' => 'owner@example.test', 'password' => 'wrong-password'])
                ->assertUnprocessable()
                ->assertJsonPath('error.details.email.0', 'These credentials do not match our records.');
        }

        $this->postJson('/api/v1/auth/login', ['email' => 'owner@example.test', 'password' => self::PASSWORD])
            ->assertTooManyRequests()->assertJsonPath('error.code', 'RATE_LIMITED')->assertHeader('Retry-After');
    }

    public function test_suspended_accounts_cannot_sign_in_or_use_an_existing_session(): void
    {
        $user = $this->supplierUser(['email' => 'owner@example.test']);
        $user->forceFill(['status' => UserStatus::Suspended])->save();

        $this->postJson('/api/v1/auth/login', ['email' => 'owner@example.test', 'password' => self::PASSWORD])
            ->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_SUSPENDED');

        $this->actingAs($user->fresh(), 'web')->getJson('/api/v1/me')
            ->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_SUSPENDED');
    }

    public function test_logout_ends_the_session(): void
    {
        $user = $this->supplierUser();

        $this->actingAs($user, 'web')->postJson('/api/v1/auth/logout')->assertNoContent();
        app('auth')->forgetGuards();

        $this->getJson('/api/v1/me')->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');
    }

    public function test_me_requires_authentication_and_never_exposes_numeric_ids(): void
    {
        $this->getJson('/api/v1/me')->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');

        $user = $this->supplierUser();
        $data = $this->actingAs($user, 'web')->getJson('/api/v1/me')->assertOk()->json('data');

        $this->assertSame(['id', 'name', 'email', 'email_verified', 'roles', 'suppliers'], array_keys($data));
        $this->assertSame($user->ulid, $data['id']);
    }

    public function test_forgot_password_gives_the_same_answer_for_unknown_emails_and_links_to_the_spa(): void
    {
        Notification::fake();
        $user = $this->supplierUser(['email' => 'owner@example.test']);

        $known = $this->postJson('/api/v1/auth/forgot-password', ['email' => 'owner@example.test'])->assertAccepted()->json();
        $unknown = $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nobody@example.test'])->assertAccepted()->json();
        $this->assertSame($known, $unknown);

        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $notification) use ($user) {
            $url = $notification->toMail($user)->actionUrl;

            return str_starts_with($url, 'http://localhost:5173/reset-password?token=') && str_contains($url, 'email=owner%40example.test');
        });
    }

    public function test_password_reset_token_works_once(): void
    {
        $user = $this->supplierUser(['email' => 'owner@example.test']);
        $token = Password::broker()->createToken($user);
        $payload = ['token' => $token, 'email' => 'owner@example.test', 'password' => 'a-brand-new-password', 'password_confirmation' => 'a-brand-new-password'];

        $this->postJson('/api/v1/auth/reset-password', $payload)->assertOk();
        $this->postJson('/api/v1/auth/reset-password', $payload)->assertUnprocessable();

        $this->postJson('/api/v1/auth/login', ['email' => 'owner@example.test', 'password' => 'a-brand-new-password'])->assertOk();
        $this->assertTrue(AuditLog::where('action', 'account.password_reset')->exists());
    }

    public function test_email_verification_link_goes_through_the_spa_and_verifies_once(): void
    {
        $user = $this->supplierUser(['email_verified_at' => null]);

        $mailUrl = (new VerifyEmail)->toMail($user)->actionUrl;
        $this->assertStringStartsWith('http://localhost:5173/verify-email?verify_url=', $mailUrl);
        parse_str((string) parse_url($mailUrl, PHP_URL_QUERY), $query);
        $apiUrl = $query['verify_url'];
        $this->assertStringStartsWith('http://localhost:8000/api/v1/auth/email/verify/'.$user->ulid.'/', $apiUrl);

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

    public function test_registration_is_throttled_per_ip(): void
    {
        for ($i = 1; $i <= 5; $i++) {
            $this->postJson('/api/v1/auth/register', $this->registration(['email' => "owner{$i}@example.test"]))->assertCreated();
            app('auth')->forgetGuards();
        }

        $this->postJson('/api/v1/auth/register', $this->registration(['email' => 'owner6@example.test']))
            ->assertTooManyRequests();
    }
}
