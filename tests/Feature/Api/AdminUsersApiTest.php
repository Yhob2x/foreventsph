<?php

namespace Tests\Feature\Api;

use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Admin user accounts (M33): find, view, suspend and reinstate. */
class AdminUsersApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private const URL = '/api/v1/admin/users';

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->admin = $this->user('admin', ['name' => 'Test Operator']); // a random name could match a search
    }

    private function user(string $role, array $attributes = []): User
    {
        $user = User::factory()->withTwoFactor()->create($attributes);
        $user->assignRole($role);

        return $user;
    }

    public function test_only_admins_can_use_the_user_endpoints(): void
    {
        $target = $this->user('customer');
        $this->getJson(self::URL)->assertUnauthorized();

        foreach (['customer', 'supplier'] as $role) {
            $this->actingAs($this->user($role));
            $this->getJson(self::URL)->assertForbidden();
            $this->getJson(self::URL."/{$target->ulid}")->assertForbidden();
            $this->postJson(self::URL."/{$target->ulid}/suspend", ['reason' => 'Fake inquiries'])->assertForbidden();
            $this->postJson(self::URL."/{$target->ulid}/reinstate", ['reason' => 'Fake inquiries'])->assertForbidden();
        }
        $this->assertSame(UserStatus::Active, $target->refresh()->status);
    }

    public function test_list_is_searchable_filterable_and_never_exposes_secrets_or_internal_ids(): void
    {
        $ana = $this->user('customer', ['name' => 'Ana Cruz', 'email' => 'ana@example.test']);
        $this->user('supplier', ['name' => 'Ben Uy', 'email' => 'ben@example.test']);
        $this->user('customer', ['name' => 'Off 100% Deals', 'email' => 'deals@example.test']);
        $ana->forceFill(['status' => UserStatus::Suspended])->save();
        $this->actingAs($this->admin);

        $row = $this->getJson(self::URL.'?q=ana')->assertOk()->assertJsonCount(1, 'data')->json('data.0');
        $this->assertSame(['id', 'name', 'email', 'roles', 'status', 'created_at', 'last_login_at', 'can_change_status'], array_keys($row));
        $this->assertSame($ana->ulid, $row['id']);

        $this->getJson(self::URL.'?role=supplier')->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Ben Uy');
        $this->getJson(self::URL.'?status=suspended')->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Ana Cruz');
        // A search is text, not a pattern.
        $this->getJson(self::URL.'?q='.urlencode('100%'))->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Off 100% Deals');
        $this->getJson(self::URL.'?q=%25')->assertJsonCount(1, 'data');
        // Each search leaves a trace, without the name or email that was typed; opening the list does not.
        $searches = AuditLog::where('action', 'user.searched')->get();
        $this->assertCount(3, $searches);
        $this->assertStringNotContainsString('ana', strtolower((string) json_encode($searches->first()->changes)));
        $this->getJson(self::URL.'?status=nope')->assertUnprocessable();
        $this->getJson(self::URL.'?role=owner')->assertUnprocessable();
    }

    public function test_detail_shows_businesses_and_counts_and_is_audited(): void
    {
        $owner = $this->user('supplier');
        $supplier = $this->publicSupplier();
        $supplier->members()->attach($owner, ['role' => 'owner', 'accepted_at' => now()]);

        $this->actingAs($this->admin)->getJson(self::URL."/{$owner->ulid}")->assertOk()
            ->assertJsonPath('data.businesses.0.id', $supplier->ulid)
            ->assertJsonPath('data.businesses.0.slug', $supplier->slug)
            ->assertJsonPath('data.inquiries_count', 0)
            ->assertJsonPath('data.event_requests_count', 0)
            ->assertJsonPath('data.history', []);

        $log = AuditLog::where('action', 'user.viewed')->sole();
        $this->assertSame([$this->admin->id, $owner->id], [$log->actor_user_id, $log->auditable_id]);
        $this->getJson(self::URL.'/01JUNKNOWN0000000000000000')->assertNotFound();
    }

    public function test_suspend_blocks_the_account_and_reinstate_restores_it(): void
    {
        $customer = $this->user('customer');
        $token = $customer->remember_token;
        $url = self::URL."/{$customer->ulid}";

        $this->actingAs($this->admin)->postJson("{$url}/suspend")->assertUnprocessable();
        $this->postJson("{$url}/suspend", ['reason' => 'Sent fake inquiries to many suppliers.'])->assertOk()
            ->assertJsonPath('data.status', 'suspended')
            ->assertJsonPath('data.history.0.action', 'user.suspended')
            ->assertJsonPath('data.history.0.reason', 'Sent fake inquiries to many suppliers.');
        $this->assertNotSame($token, $customer->refresh()->remember_token);
        $this->assertSame($this->admin->id, AuditLog::where('action', 'user.suspended')->sole()->actor_user_id);
        // Twice is a conflict, not a second audit entry.
        $this->postJson("{$url}/suspend", ['reason' => 'Again, same reason.'])->assertConflict();
        $this->assertSame(1, AuditLog::where('action', 'user.suspended')->count());

        $this->actingAs($customer)->getJson('/api/v1/me/favorites')->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_SUSPENDED');

        $this->actingAs($this->admin)->postJson("{$url}/reinstate", ['reason' => 'Customer explained the mistake.'])->assertOk()
            ->assertJsonPath('data.status', 'active');
        $this->postJson("{$url}/reinstate", ['reason' => 'Customer explained the mistake.'])->assertConflict();
    }

    public function test_a_suspended_user_cannot_open_signed_in_pages(): void
    {
        $customer = $this->user('customer');
        $customer->forceFill(['status' => UserStatus::Suspended])->save();

        $this->actingAs($customer)->get('/account')->assertRedirect();
        $this->assertGuest('web');
    }

    public function test_admin_accounts_are_changed_by_super_admins_only_and_never_by_themselves(): void
    {
        $super = $this->user('super_admin');
        $other = $this->user('admin');
        $body = ['reason' => 'Left the team this week.'];

        $this->actingAs($this->admin)->postJson(self::URL."/{$other->ulid}/suspend", $body)->assertForbidden();
        $this->postJson(self::URL."/{$super->ulid}/suspend", $body)->assertForbidden();
        $this->postJson(self::URL."/{$this->admin->ulid}/suspend", $body)->assertForbidden();
        $this->actingAs($super)->postJson(self::URL."/{$super->ulid}/suspend", $body)->assertForbidden();

        $this->postJson(self::URL."/{$other->ulid}/suspend", $body)->assertOk();
        $this->assertSame(UserStatus::Suspended, $other->refresh()->status);
    }

    public function test_a_deleted_account_cannot_be_brought_back_by_reinstating(): void
    {
        $gone = $this->user('customer');
        $gone->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()])->save();

        $this->actingAs($this->admin);
        foreach (['suspend', 'reinstate'] as $action) {
            $this->postJson(self::URL."/{$gone->ulid}/{$action}", ['reason' => 'Testing the closed account.'])->assertConflict();
        }
        $this->assertSame(UserStatus::Deactivated, $gone->refresh()->status);
    }
}
