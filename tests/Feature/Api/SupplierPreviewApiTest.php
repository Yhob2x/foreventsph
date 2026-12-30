<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierStatus;
use App\Models\Supplier;
use App\Models\User;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** WP-9.35: a business sees its own page before it is online; nobody else does. */
class SupplierPreviewApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    public function test_only_members_preview_a_profile_that_is_not_online(): void
    {
        $this->seed([RoleSeeder::class, ConsentTextSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $supplier = $this->publicSupplier();
        $public = $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk()->json('data');
        $supplier->forceFill(['status' => SupplierStatus::Draft])->save();
        $api = "/api/v1/supplier/businesses/{$supplier->ulid}/preview";
        $page = "/supplier/{$supplier->slug}/preview";

        $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertNotFound();
        $this->getJson($api)->assertUnauthorized();
        $this->get($page)->assertRedirect();

        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $preview = $this->actingAs($owner)->getJson($api)->assertOk()->json('data');
        // The same facts as the public page; only the badges depend on being online.
        $this->assertSame(array_diff_key($public, ['badges' => 1]), array_diff_key($preview, ['badges' => 1]));
        $this->get($page)->assertOk()->assertSee('noindex, nofollow', false)
            ->assertInertia(fn ($inertia) => $inertia->component('public/supplier')->where('preview', $supplier->ulid));
        $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertNotFound();

        // A business that has nothing yet.
        $empty = Supplier::factory()->create(['status' => SupplierStatus::Draft, 'facebook_url' => null]);
        $other = $this->memberOf($empty);
        $other->assignRole('supplier');
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->actingAs($other)->getJson("/api/v1/supplier/businesses/{$empty->ulid}/preview")->assertOk()->assertJsonPath('data.contact.messenger_url', null);
        $this->getJson($api)->assertNotFound();
        $this->get($page)->assertNotFound();

        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->actingAs($customer)->getJson($api)->assertForbidden();
    }
}
