<?php

namespace Tests\Feature\Security;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Models\Supplier;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SuspensionEvasionTest extends TestCase
{
    use RefreshDatabase;

    /** The owner of a suspended business deletes it and starts again with the same name and Page. */
    public function test_the_reviewer_sees_that_a_new_business_replaces_a_suspended_one(): void
    {
        $this->seed(RoleSeeder::class);
        $owner = User::factory()->create();
        $owner->assignRole('supplier');
        $admin = User::factory()->withTwoFactor()->create();
        $admin->assignRole('super_admin');
        $page = 'https://www.facebook.com/bad.actor.studio';
        $old = Supplier::factory()->published()->create(['name' => 'Bad Actor Studio', 'facebook_url' => $page, 'status' => SupplierStatus::Suspended]);
        $old->members()->attach($owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);

        $delete = $this->actingAs($owner)->deleteJson("/api/v1/supplier/businesses/{$old->ulid}", ['name' => 'Bad Actor Studio', 'confirm' => 'Bad Actor Studio', 'confirm_name' => 'Bad Actor Studio']);
        $delete->assertSuccessful();
        $new = $this->postJson('/api/v1/supplier/businesses', ['name' => 'Bad Actor Studio'])->assertCreated()->json('data.id');
        $this->patchJson("/api/v1/supplier/businesses/{$new}", ['facebook_url' => $page])->assertOk();

        $shared = $this->actingAs($admin)->getJson("/api/v1/admin/suppliers/{$new}")->assertOk()->json('data.shared_contacts');
        $this->assertContains($old->ulid, array_column($shared, 'id'), 'The review page says nothing about the suspended business of the same owner');
    }
}
