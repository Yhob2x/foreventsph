<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierMemberRole;
use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\PlatformSetting;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionLimit;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierInvite;
use App\Models\User;
use App\Services\Billing\SubscriptionService;
use App\Services\Entitlements\EntitlementService;
use App\Services\Suppliers\SupplierTeamService;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Audit R13: supplier team members, invites, removal, ownership transfer and activity log. */
class SupplierTeamApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private Supplier $supplier;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
        $this->supplier = $this->publicSupplier();
        $this->owner = $this->memberOf($this->supplier);
        $this->owner->assignRole('supplier');
        $this->setTeamLimit(3);
    }

    public function test_invite_lifecycle_with_matching_google_email(): void
    {
        $link = $this->invite('Ana@Example.com')->assertCreated()->assertJsonPath('data.email', 'ana@example.com')->json('data.link');
        $token = Str::afterLast($link, '/');
        $this->assertSame(48, strlen($token));
        $this->assertNull(SupplierInvite::where('token_hash', $token)->first(), 'only the hash is stored');

        $this->getJson("/api/v1/supplier-invites/{$token}")->assertOk()
            ->assertJsonPath('data.business', $this->supplier->name)->assertJsonPath('data.usable', true)
            ->assertJsonPath('data.email_hint', 'a••@example.com');

        $wrong = $this->googleUser('someone@example.com');
        $this->actingAs($wrong)->postJson("/api/v1/supplier-invites/{$token}/accept")->assertForbidden()->assertJsonPath('error.code', 'INVITE_EMAIL_MISMATCH');
        // Same address but never confirmed by Google: rejected too.
        $unverified = User::factory()->create(['email' => 'ana@example.com', 'google_id' => null]);
        $this->actingAs($unverified)->postJson("/api/v1/supplier-invites/{$token}/accept")->assertForbidden();
        $unverified->forceDelete();

        $ana = $this->googleUser('ANA@example.COM');
        $this->actingAs($ana)->postJson("/api/v1/supplier-invites/{$token}/accept")->assertOk()->assertJsonPath('data.business.id', $this->supplier->ulid);
        $this->assertTrue($ana->fresh()->hasRole('supplier'));
        $this->assertSame(SupplierMemberRole::Editor, $this->supplier->members()->whereKey($ana->id)->first()->pivot->role);
        $this->assertSame(1, $this->owner->notifications()->where('data->type', 'team.member_joined')->count());

        // Single use.
        $this->actingAs($ana)->postJson("/api/v1/supplier-invites/{$token}/accept")->assertStatus(410);
        $this->getJson("/api/v1/supplier-invites/{$token}")->assertOk()->assertJsonPath('data.usable', false);
        $this->getJson('/api/v1/supplier-invites/'.Str::random(48))->assertNotFound();
    }

    public function test_expired_and_revoked_invites_cannot_be_accepted(): void
    {
        $expired = $this->tokenFor('late@example.com');
        SupplierInvite::where('email', 'late@example.com')->update(['expires_at' => now()->subMinute()]);
        $this->actingAs($this->googleUser('late@example.com'))->postJson("/api/v1/supplier-invites/{$expired}/accept")
            ->assertStatus(410)->assertJsonPath('error.code', 'INVITE_UNAVAILABLE');

        $revoked = $this->tokenFor('gone@example.com');
        $invite = SupplierInvite::where('email', 'gone@example.com')->firstOrFail();
        $this->actingAs($this->owner)->deleteJson($this->url("team/invites/{$invite->id}"))->assertNoContent();
        $this->actingAs($this->googleUser('gone@example.com'))->postJson("/api/v1/supplier-invites/{$revoked}/accept")->assertStatus(410);

        // Re-inviting the same email gives a new link; the old one stops working.
        $first = $this->tokenFor('again@example.com');
        $second = $this->tokenFor('again@example.com');
        $this->assertSame(1, SupplierInvite::where('email', 'again@example.com')->count());
        $again = $this->googleUser('again@example.com');
        $this->actingAs($again)->postJson("/api/v1/supplier-invites/{$first}/accept")->assertStatus(410);
        $this->actingAs($again)->postJson("/api/v1/supplier-invites/{$second}/accept")->assertOk();
    }

    public function test_seat_limit_applies_at_invite_and_at_accept(): void
    {
        $this->setTeamLimit(2); // owner + one
        $token = $this->tokenFor('one@example.com');
        $this->invite('two@example.com')->assertStatus(409)->assertJsonPath('error.code', 'TEAM_FULL');

        // A second business member joined meanwhile (e.g. a racing accept): the pending invite can no longer be used.
        $other = $this->googleUser('other@example.com');
        $this->supplier->members()->attach($other->id, ['role' => SupplierMemberRole::Editor->value, 'accepted_at' => now()]);
        $this->actingAs($this->googleUser('one@example.com'))->postJson("/api/v1/supplier-invites/{$token}/accept")
            ->assertStatus(409)->assertJsonPath('error.code', 'TEAM_FULL')
            ->assertJsonPath('error.message', "This team has no free place on the business's plan. Ask the owner to make room, then open this link again.");

        // A downgrade keeps existing members but blocks new invites.
        $this->setTeamLimit(1);
        $this->actingAs($this->owner)->getJson($this->url('team'))->assertOk()->assertJsonCount(2, 'data.members')->assertJsonPath('data.seats.max', 1);
        $this->invite('three@example.com')->assertStatus(409);
    }

    /** BR-032 (integrity audit O-04): over the plan's team size, the editors who joined last can only look. */
    public function test_editors_over_the_plans_team_size_can_only_view(): void
    {
        $first = $this->editor('first@example.com');
        $this->travel(1)->hours();
        $second = $this->editor('second@example.com');
        $edit = fn (User $user) => $this->actingAs($user)->patchJson($this->url(''), ['tagline' => 'By '.$user->email]);
        $edit($second)->assertOk();

        $this->setTeamLimit(2); // the owner and one editor
        $edit($this->owner)->assertOk();
        $edit($first)->assertOk();
        $edit($second)->assertForbidden();
        $this->actingAs($second)->putJson($this->url('service-areas'), ['service_areas' => ['kabankalan-city']])->assertForbidden();
        $this->actingAs($second)->getJson($this->url(''))->assertOk();
        $this->actingAs($second)->getJson($this->url('inquiries'))->assertOk();
        $this->actingAs($second)->getJson('/api/v1/me')->assertOk()->assertJsonPath('data.suppliers.0.read_only', true);
        $this->actingAs($first)->getJson('/api/v1/me')->assertOk()->assertJsonPath('data.suppliers.0.read_only', false);
        $this->assertSame([false, false, true], array_column($this->actingAs($this->owner)->getJson($this->url('team'))->assertOk()->json('data.members'), 'read_only'));

        // The check above runs before the supplier row lock, so the write looks the plan up again instead of using that answer.
        $this->assertTrue(Gate::forUser($first)->allows('update', $this->supplier));
        SubscriptionLimit::whereRelation('feature', 'feature_key', 'service_areas.max')->update(['value' => '7']);
        $this->assertSame(7, app(EntitlementService::class)->limit($this->supplier, 'service_areas.max'));

        // Removing someone, or a bigger plan, gives the place back.
        $this->actingAs($this->owner)->deleteJson($this->url("team/members/{$first->ulid}"))->assertNoContent();
        $edit($second)->assertOk();
        $this->setTeamLimit(1);
        $edit($second)->assertForbidden();
        $edit($this->owner)->assertOk();
        $this->actingAs($second)->postJson($this->url('team/leave'))->assertNoContent();
    }

    public function test_a_full_team_offers_an_upgrade_only_when_one_can_be_bought(): void
    {
        $this->setTeamLimit(1);
        $this->invite('one@example.com')->assertStatus(409)->assertJsonPath('error.message', 'Your plan has room for the owner only.');

        SubscriptionPlan::where('code', 'pro')->update(['is_public' => true]);
        $this->invite('one@example.com')->assertJsonPath('error.message', 'Your plan has room for the owner only.');

        PlatformSetting::forceCreate(['setting_key' => SubscriptionService::INSTRUCTIONS_KEY, 'value' => 'GCash 0900 000 0000 (test)', 'value_type' => 'string']);
        $this->invite('one@example.com')->assertJsonPath('error.message', 'Your plan has room for the owner only. Upgrade your plan to add people.');

        $this->setTeamLimit(2);
        $this->invite('one@example.com')->assertCreated();
        $this->invite('two@example.com')->assertJsonPath('error.message', 'Your plan allows 2 team members. Upgrade your plan or remove someone first.');
    }

    public function test_editors_cannot_reach_owner_only_endpoints(): void
    {
        $editor = $this->editor();
        $this->actingAs($editor)->postJson($this->url('team/invites'), ['email' => 'x@example.com'])->assertForbidden();
        $this->actingAs($editor)->deleteJson($this->url("team/members/{$this->owner->ulid}"))->assertForbidden();
        $this->actingAs($editor)->postJson($this->url('team/transfer'), ['user' => $editor->ulid, 'confirm_name' => $this->supplier->name])->assertForbidden();
        $this->actingAs($editor)->getJson($this->url('team/activity'))->assertForbidden();
        $this->actingAs($editor)->postJson($this->url('billing/cancel'))->assertForbidden();
        $this->actingAs($editor)->deleteJson($this->url(''), ['confirm_name' => $this->supplier->name])->assertForbidden();
        $this->assertNotSoftDeleted($this->supplier);

        // Editors see the team without emails or invites, and can still edit content.
        $this->actingAs($editor)->getJson($this->url('team'))->assertOk()
            ->assertJsonPath('data.can_manage', false)->assertJsonPath('data.members.0.email', null)->assertJsonPath('data.invites', []);
        $this->actingAs($editor)->patchJson($this->url(''), ['tagline' => 'Edited by an editor'])->assertOk();

        // Non-members get 404.
        $stranger = $this->googleUser('stranger@example.com');
        $stranger->assignRole('supplier');
        $this->actingAs($stranger)->getJson($this->url('team'))->assertNotFound();
    }

    public function test_only_the_owner_changes_the_name_link_and_contact_details(): void
    {
        $this->supplier->forceFill(['name' => 'Bloom Studio', 'public_phone' => '+639171234567', 'facebook_url' => 'https://www.facebook.com/bloom.studio', 'instagram_url' => null])->save();
        $slug = $this->supplier->slug;
        $url = '/api/v1/supplier/businesses/'.$this->supplier->ulid;
        $editor = $this->editor();

        foreach ([
            ['name' => 'Famous Events'], ['slug' => 'famous-events'], ['public_email' => 'me@example.com'], ['public_phone' => '0918 765 4321'], ['public_phone' => null],
            ['facebook_url' => 'https://www.facebook.com/another.page'], ['instagram_url' => 'https://www.instagram.com/another'],
            ['tiktok_url' => 'https://www.tiktok.com/@another'], ['website_url' => 'https://example.com'],
        ] as $change) {
            // Nothing of a refused request is saved, the allowed fields included.
            $this->actingAs($editor)->patchJson($url, ['tagline' => 'Not saved', ...$change])->assertForbidden()->assertJsonPath('error.code', 'OWNER_ONLY');
        }
        $fresh = $this->supplier->fresh();
        $this->assertSame(['Bloom Studio', $slug, null, '+639171234567'], [$fresh->name, $fresh->slug, $fresh->public_email, $fresh->public_phone]);
        $this->assertNotSame('Not saved', $fresh->tagline);
        $this->assertDatabaseCount('supplier_slug_redirects', 0);

        // The rest of the profile is open to editors, also when the form sends the same contact details back.
        $this->patchJson($url, ['tagline' => 'Flowers for every event', 'address_line' => 'Rizal Street', 'name' => 'Bloom Studio', 'slug' => $slug, 'public_phone' => '0917 123 4567'])
            ->assertOk()->assertJsonPath('data.tagline', 'Flowers for every event');
        $this->actingAs($this->owner)->patchJson($url, ['name' => 'Bloom Events', 'public_phone' => '0918 765 4321'])->assertOk()->assertJsonPath('data.name', 'Bloom Events');
    }

    public function test_remove_and_leave_never_drop_the_last_owner(): void
    {
        $editor = $this->editor();
        $this->actingAs($this->owner)->deleteJson($this->url("team/members/{$this->owner->ulid}"))->assertStatus(409)->assertJsonPath('error.code', 'OWNER_CANNOT_BE_REMOVED');
        $this->actingAs($this->owner)->postJson($this->url('team/leave'))->assertStatus(409)->assertJsonPath('error.code', 'LAST_OWNER');

        $this->actingAs($this->owner)->deleteJson($this->url("team/members/{$editor->ulid}"))->assertNoContent();
        $this->assertFalse($this->supplier->members()->whereKey($editor->id)->exists());
        $this->assertDatabaseHas('audit_logs', ['action' => 'supplier.team.member_removed', 'actor_user_id' => $this->owner->id, 'auditable_id' => $this->supplier->id]);

        $leaver = $this->editor('leaver@example.com');
        $this->actingAs($leaver)->postJson($this->url('team/leave'))->assertNoContent();
        $this->assertDatabaseHas('audit_logs', ['action' => 'supplier.team.member_left', 'actor_user_id' => $leaver->id]);
    }

    public function test_transfer_requires_exact_name_and_is_audited(): void
    {
        $editor = $this->editor();
        $this->actingAs($this->owner)->postJson($this->url('team/transfer'), ['user' => $editor->ulid, 'confirm_name' => 'wrong'])
            ->assertUnprocessable()->assertJsonValidationErrors('confirm_name', 'error.details');
        $outsider = $this->googleUser('outsider@example.com');
        $this->actingAs($this->owner)->postJson($this->url('team/transfer'), ['user' => $outsider->ulid, 'confirm_name' => $this->supplier->name])
            ->assertUnprocessable();

        [$invite] = app(SupplierTeamService::class)->invite($this->supplier, $this->owner, 'friend@example.test');
        $this->actingAs($this->owner)->postJson($this->url('team/transfer'), ['user' => $editor->ulid, 'confirm_name' => $this->supplier->name])->assertNoContent();
        $this->assertFalse($invite->fresh()->isPending(), 'a link of the former owner still works');
        $this->assertSame(SupplierMemberRole::Owner, $this->supplier->members()->whereKey($editor->id)->first()->pivot->role);
        $this->assertSame(SupplierMemberRole::Editor, $this->supplier->members()->whereKey($this->owner->id)->first()->pivot->role);
        $log = AuditLog::where('action', 'supplier.team.ownership_transferred')->sole();
        $this->assertSame($this->owner->id, $log->actor_user_id);
        $this->assertEquals(['from' => $this->owner->ulid, 'to' => $editor->ulid], $log->changes, 'ids only');
        $this->actingAs($editor)->getJson($this->url('team/activity'))->assertOk()
            ->assertJsonPath('data.0.details.from_name', $this->owner->name)->assertJsonPath('data.0.details.to_name', $editor->name);
        $this->assertSame(1, $this->owner->notifications()->where('data->type', 'team.ownership_transferred')->count());

        // The previous owner is now an editor and lost billing.
        $this->actingAs($this->owner)->postJson($this->url('billing/cancel'))->assertForbidden();
    }

    public function test_ownership_cannot_go_to_a_suspended_member(): void
    {
        $editor = $this->editor();
        $editor->forceFill(['status' => UserStatus::Suspended])->save();

        $this->actingAs($this->owner)->postJson($this->url('team/transfer'), ['user' => $editor->ulid, 'confirm_name' => $this->supplier->name])
            ->assertUnprocessable();
        $this->assertSame(SupplierMemberRole::Editor, $this->supplier->members()->whereKey($editor->id)->first()->pivot->role);
        $this->assertSame(SupplierMemberRole::Owner, $this->supplier->members()->whereKey($this->owner->id)->first()->pivot->role);
    }

    public function test_no_name_or_email_of_a_former_member_is_left_after_their_account_is_erased(): void
    {
        $token = $this->tokenFor('ana.reyes@example.com');
        $ana = $this->googleUser('ana.reyes@example.com');
        $ana->forceFill(['name' => 'Ana Reyes'])->save();
        $this->actingAs($ana)->postJson("/api/v1/supplier-invites/{$token}/accept")->assertOk();
        $this->actingAs($this->owner)->deleteJson($this->url("team/members/{$ana->ulid}"))->assertNoContent();
        $this->tokenFor('ana.reyes@example.com'); // invited again, never accepted

        $ana->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()->subDays(31)])->save();
        $this->artisan('account:purge-deleted')->assertSuccessful();

        $this->assertSame(0, SupplierInvite::count());
        $audit = AuditLog::all()->toJson();
        $this->assertStringNotContainsStringIgnoringCase('ana.reyes', $audit);
        $this->assertStringNotContainsStringIgnoringCase('Ana Reyes', $audit);
        $this->actingAs($this->owner)->getJson($this->url('team/activity'))->assertOk()
            ->assertJsonPath('data.0.details.email', null)->assertJsonPath('data.1.details.name', 'Deleted user');
    }

    public function test_activity_log_is_scoped_to_the_business(): void
    {
        $this->tokenFor('mine@example.com');
        $other = $this->publicSupplier(attributes: ['name' => 'Other Business']);
        $otherOwner = $this->memberOf($other);
        $otherOwner->assignRole('supplier');
        $this->actingAs($otherOwner)->postJson("/api/v1/supplier/businesses/{$other->ulid}/team/invites", ['email' => 'theirs@example.com']);

        $this->actingAs($this->owner)->getJson($this->url('team/activity'))->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.action', 'supplier.team.invite_created')
            ->assertJsonPath('data.0.details.invite', SupplierInvite::where('email', 'mine@example.com')->sole()->id)->assertJsonPath('data.0.actor', $this->owner->name);
    }

    public function test_the_audit_log_never_holds_names_or_emails_and_the_purge_removes_a_persons_invites(): void
    {
        $token = $this->tokenFor('ana@example.com');
        $this->tokenFor('ana@example.com'); // renewed
        $token = $this->tokenFor('ana@example.com');
        $ana = $this->googleUser('ana@example.com');
        $ana->forceFill(['name' => 'Ana Erasable'])->save();
        $this->actingAs($ana)->postJson("/api/v1/supplier-invites/{$token}/accept")->assertOk();
        $this->actingAs($this->owner)->postJson($this->url('team/transfer'), ['user' => $ana->ulid, 'confirm_name' => $this->supplier->name])->assertNoContent();
        $this->actingAs($ana)->postJson($this->url('team/transfer'), ['user' => $this->owner->ulid, 'confirm_name' => $this->supplier->name])->assertNoContent();
        $this->actingAs($this->owner)->deleteJson($this->url("team/members/{$ana->ulid}"))->assertNoContent();
        $this->editor('leaver@example.com');
        $other = $this->publicSupplier(attributes: ['name' => 'Other Business']);
        $pending = SupplierInvite::forceCreate(['supplier_id' => $other->id, 'email' => 'ana@example.com', 'role' => 'editor', 'token_hash' => str_repeat('b', 64), 'expires_at' => now()->addDay()]);

        $ana->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()->subDays(31)])->save();
        $this->artisan('account:purge-deleted')->assertSuccessful();

        $log = AuditLog::query()->get()->map(fn (AuditLog $row) => json_encode([$row->changes, $row->reason]))->join("\n");
        $this->assertStringNotContainsString('Ana Erasable', $log);
        $this->assertStringNotContainsString('@example.com', $log);
        $this->assertNull($pending->fresh());
        $this->assertSame(0, SupplierInvite::where('email', 'ana@example.com')->count());
    }

    private function setTeamLimit(int $max): void
    {
        $feature = SubscriptionFeature::where('feature_key', 'team.max_members')->firstOrFail();
        $free = SubscriptionPlan::where('is_default', true)->firstOrFail();
        SubscriptionLimit::where('subscription_plan_id', $free->id)->where('subscription_feature_id', $feature->id)->update(['value' => (string) $max]);
        app(EntitlementService::class)->flush();
    }

    private function url(string $path): string
    {
        return rtrim("/api/v1/supplier/businesses/{$this->supplier->ulid}/{$path}", '/');
    }

    private function invite(string $email): TestResponse
    {
        return $this->actingAs($this->owner)->postJson($this->url('team/invites'), ['email' => $email]);
    }

    private function tokenFor(string $email): string
    {
        return Str::afterLast($this->invite($email)->assertCreated()->json('data.link'), '/');
    }

    private function googleUser(string $email): User
    {
        return User::factory()->create(['email' => $email, 'google_id' => (string) Str::uuid(), 'email_verified_at' => now()]);
    }

    private function editor(string $email = 'editor@example.com'): User
    {
        $user = $this->googleUser($email);
        $user->assignRole('supplier');
        $this->supplier->members()->attach($user->id, ['role' => SupplierMemberRole::Editor->value, 'accepted_at' => now()]);

        return $user;
    }
}
