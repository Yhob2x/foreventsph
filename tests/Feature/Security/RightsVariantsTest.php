<?php

namespace Tests\Feature\Security;

use App\Enums\EventPlanRole;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Models\Supplier;
use App\Models\User;
use App\Services\EventPlans\EventPlanMemberService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

class RightsVariantsTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
    }

    /** Same owner, suspended business deleted, new name and no contact yet. */
    public function test_the_reviewer_sees_a_suspended_business_of_the_same_owner_under_another_name(): void
    {
        $owner = $this->user('supplier', 'owner@example.test');
        $admin = User::factory()->withTwoFactor()->create();
        $admin->assignRole('super_admin');
        $old = Supplier::factory()->published()->create(['name' => 'Bad Actor Studio', 'facebook_url' => 'https://www.facebook.com/bad.actor', 'status' => SupplierStatus::Suspended]);
        $old->members()->attach($owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $this->actingAs($owner)->deleteJson("/api/v1/supplier/businesses/{$old->ulid}", ['name' => $old->name, 'confirm' => $old->name, 'confirm_name' => $old->name])->assertSuccessful();
        $new = $this->postJson('/api/v1/supplier/businesses', ['name' => 'Sunny Weddings'])->assertCreated()->json('data.id');
        $this->patchJson("/api/v1/supplier/businesses/{$new}", ['facebook_url' => 'https://www.facebook.com/sunny.weddings'])->assertOk();

        $data = $this->actingAs($admin)->getJson("/api/v1/admin/suppliers/{$new}")->assertOk()->json('data');
        $this->assertContains($old->ulid, array_column($data['shared_contacts'], 'id'), implode(',', array_keys($data)));
    }

    public function test_a_suspended_business_cannot_be_given_to_somebody_else(): void
    {
        $owner = $this->user('supplier', 'owner@example.test');
        $friend = $this->user('supplier', 'friend@example.test');
        $business = Supplier::factory()->published()->create(['status' => SupplierStatus::Suspended]);
        $business->members()->attach([$owner->id => ['role' => 'owner', 'accepted_at' => now()], $friend->id => ['role' => 'editor', 'accepted_at' => now()]]);
        $body = ['user' => $friend->ulid, 'confirm_name' => $business->name];

        $this->actingAs($owner)->postJson("/api/v1/supplier/businesses/{$business->ulid}/team/transfer", $body)->assertStatus(409);
        $business->forceFill(['status' => SupplierStatus::Published])->save();
        $this->postJson("/api/v1/supplier/businesses/{$business->ulid}/team/transfer", $body)->assertNoContent();
    }

    public function test_an_invite_of_an_administrator_whose_account_ended_stops_working(): void
    {
        $plan = $this->plan();
        $manager = $this->planMember($plan, 'administrator', 'manager@example.test');
        $this->actingAs($manager)->postJson($this->on($plan, '/invites'), ['email' => 'friend@example.test', 'role' => 'viewer'])->assertSuccessful();
        $token = app(EventPlanMemberService::class)->invite($plan, $manager, 'friend@example.test', EventPlanRole::Viewer);
        $this->actingAs($manager)->deleteJson('/api/v1/me', ['confirm' => true])->assertSuccessful();
        app('auth')->forgetGuards();
        $friend = $this->user('customer', 'friend@example.test');
        $this->actingAs($friend)->postJson("/api/v1/event-plan-invites/{$token}/accept")->assertStatus(410);
    }
}
