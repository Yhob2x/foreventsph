<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierMemberRole;
use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\Supplier;
use App\Models\User;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Factory as HttpFactory;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * WP-2.1: customer accounts with Google sign-in (ADR-0006), profile, data export and deletion (REQ-M15).
 */
class CustomerAccountApiTest extends TestCase
{
    use RefreshDatabase;

    private const CLIENT_ID = 'test-client.apps.googleusercontent.com';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, ConsentTextSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function fakeGoogle(array $overrides = []): void
    {
        config(['services.google.client_id' => self::CLIENT_ID]);
        Http::swap(new HttpFactory);
        Http::fake(['oauth2.googleapis.com/*' => Http::response(array_merge([
            'iss' => 'https://accounts.google.com',
            'aud' => self::CLIENT_ID,
            'sub' => 'customer-sub',
            'email' => 'bea@example.test',
            'email_verified' => 'true',
            'name' => 'Bea Santos',
            'exp' => (string) (time() + 3600),
        ], $overrides))]);
    }

    private function customer(): User
    {
        $user = User::factory()->create(['google_id' => 'customer-sub', 'email' => 'bea@example.test', 'password' => null]);
        $user->assignRole('customer');

        return $user;
    }

    public function test_first_customer_sign_in_needs_consent_then_creates_a_customer_only(): void
    {
        $this->fakeGoogle();

        $this->postJson('/api/v1/auth/google', ['credential' => 't', 'account_type' => 'customer'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'REGISTRATION_REQUIRED')
            ->assertJsonPath('error.details.email', 'bea@example.test');
        $this->assertSame(0, User::count());

        $this->postJson('/api/v1/auth/google', ['credential' => 't', 'account_type' => 'customer', 'accept_terms' => true, 'role' => 'admin'])
            ->assertCreated()
            ->assertJsonPath('data.roles', ['customer'])
            ->assertJsonPath('data.suppliers', []);
        $this->assertAuthenticated('web');
        $this->assertSame(0, Supplier::count());
        $this->assertTrue(AuditLog::where('action', 'account.registered')->where('changes->account_type', 'customer')->exists());

        // Signing in again creates nothing.
        $this->postJson('/api/v1/auth/google', ['credential' => 't', 'account_type' => 'customer'])->assertOk();
        $this->assertSame(1, User::count());
    }

    public function test_one_account_can_be_both_customer_and_supplier(): void
    {
        $this->customer();
        $this->fakeGoogle();

        // A customer signing in as a supplier is asked for a business first.
        $this->postJson('/api/v1/auth/google', ['credential' => 't'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'REGISTRATION_REQUIRED');

        $this->postJson('/api/v1/auth/google', ['credential' => 't', 'business_name' => 'Bea Events', 'accept_terms' => true])
            ->assertOk()
            ->assertJsonPath('data.roles', ['customer', 'supplier'])
            ->assertJsonPath('data.suppliers.0.name', 'Bea Events');
        $this->assertSame(1, User::count());
    }

    public function test_a_supplier_signing_in_as_customer_gets_the_customer_role(): void
    {
        $user = User::factory()->create(['google_id' => 'customer-sub', 'email' => 'bea@example.test']);
        $user->assignRole('supplier');
        $this->fakeGoogle();

        $this->postJson('/api/v1/auth/google', ['credential' => 't', 'account_type' => 'customer'])
            ->assertOk()->assertJsonPath('data.roles', fn (array $roles) => collect($roles)->sort()->values()->all() === ['customer', 'supplier']);
    }

    public function test_admins_cannot_sign_in_as_customers_and_deleted_accounts_cannot_sign_in(): void
    {
        $admin = User::factory()->create(['email' => 'bea@example.test']);
        $admin->assignRole('admin');
        $this->fakeGoogle();
        $this->postJson('/api/v1/auth/google', ['credential' => 't', 'account_type' => 'customer', 'accept_terms' => true])
            ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['credential']]]);
        $this->assertFalse($admin->fresh()->hasRole('customer'));

        $admin->forceDelete();
        $this->customer()->forceFill(['status' => UserStatus::Deactivated])->save();
        $this->postJson('/api/v1/auth/google', ['credential' => 't', 'account_type' => 'customer'])
            ->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_DELETED');
        $this->assertGuest('web');
    }

    public function test_customer_updates_name_and_mobile_number(): void
    {
        $user = $this->customer();

        $this->actingAs($user)->patchJson('/api/v1/me', ['name' => 'Bea', 'mobile_number' => '0917'])
            ->assertUnprocessable()->assertJsonPath('error.details.mobile_number.0', 'Enter a Philippine mobile number, like 09171234567.');

        $this->actingAs($user)->patchJson('/api/v1/me', ['name' => ' Bea S. ', 'mobile_number' => '0917 123 4567', 'email' => 'x@example.test'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Bea S.')
            ->assertJsonPath('data.mobile_number', '09171234567')
            ->assertJsonPath('data.email', 'bea@example.test');

        $this->actingAs($user)->patchJson('/api/v1/me', ['name' => 'Bea S.', 'mobile_number' => ''])
            ->assertOk()->assertJsonPath('data.mobile_number', null);
    }

    public function test_customer_saves_followed_categories(): void
    {
        $this->seed(SupplierCategorySeeder::class);
        $user = $this->customer();

        $this->putJson('/api/v1/me/interests', ['categories' => ['photography']])->assertUnauthorized();
        $this->actingAs($user)->putJson('/api/v1/me/interests', ['categories' => ['photography', 'no-such-category']])
            ->assertUnprocessable();
        $this->actingAs($user)->putJson('/api/v1/me/interests', ['categories' => ['photography', 'catering']])
            ->assertOk()->assertJsonCount(2, 'data.interests');
        $this->actingAs($user)->putJson('/api/v1/me/interests', ['categories' => []])
            ->assertOk()->assertJsonPath('data.interests', []);
    }

    public function test_export_returns_my_data_and_is_audited(): void
    {
        $user = $this->customer();
        $user->profile()->create(['mobile_number' => '09171234567']);

        $this->getJson('/api/v1/me/export')->assertUnauthorized();
        $this->actingAs($user->fresh())->getJson('/api/v1/me/export')
            ->assertOk()
            ->assertHeader('Content-Disposition', 'attachment; filename="foreventsph-my-data.json"')
            ->assertJsonPath('data.account.email', 'bea@example.test')
            ->assertJsonPath('data.profile.mobile_number', '09171234567')
            ->assertJsonMissingPath('data.account.google_id');
        $this->assertTrue(AuditLog::where('action', 'account.data_exported')->exists());
    }

    public function test_delete_needs_confirmation_and_is_blocked_for_supplier_members(): void
    {
        $user = $this->customer();
        $this->actingAs($user)->deleteJson('/api/v1/me', [])->assertUnprocessable();

        $supplier = Supplier::factory()->create();
        $supplier->members()->attach($user->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $this->actingAs($user)->deleteJson('/api/v1/me', ['confirm' => true])
            ->assertStatus(409)->assertJsonPath('error.code', 'SUPPLIER_ACCOUNT');
        $this->assertSame(UserStatus::Active, $user->fresh()->status);
    }

    public function test_delete_deactivates_now_and_the_purge_anonymizes_after_30_days(): void
    {
        $user = $this->customer();
        $user->profile()->create(['mobile_number' => '09171234567']);

        $this->actingAs($user)->deleteJson('/api/v1/me', ['confirm' => true])->assertNoContent();
        $user->refresh();
        $this->assertSame(UserStatus::Deactivated, $user->status);
        $this->assertNotNull($user->deletion_requested_at);
        $this->assertTrue(AuditLog::where('action', 'account.deletion_requested')->exists());

        // Not yet 30 days: nothing is purged.
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $this->assertSame('bea@example.test', $user->fresh()->email);

        $this->travel(31)->days();
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $purged = User::withTrashed()->find($user->id);
        $this->assertTrue($purged->trashed());
        $this->assertSame('Deleted user', $purged->name);
        $this->assertStringEndsWith('@deleted.invalid', $purged->email);
        $this->assertNull($purged->google_id);
        $this->assertSame(0, $purged->profile()->count());
        $this->assertTrue(AuditLog::where('action', 'account.purged')->exists());
    }
}
