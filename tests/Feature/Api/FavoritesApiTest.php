<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * WP-2.2: signed-in users save published suppliers (M16, REQ-M16-01, US-M16-01).
 */
class FavoritesApiTest extends TestCase
{
    use RefreshDatabase;

    private Location $city;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SupplierCategorySeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $this->city = new Location;
        $this->city->forceFill([
            'name' => 'City of Kabankalan', 'slug' => 'kabankalan-city', 'type' => LocationType::City,
            'is_active' => true, 'psgc_code' => '9920000000',
        ])->save();
    }

    private function supplier(bool $published = true): Supplier
    {
        $factory = Supplier::factory();
        $supplier = ($published ? $factory->published() : $factory)->create();
        $supplier->categories()->attach(SupplierCategory::where('slug', 'photography')->firstOrFail()->id, ['is_primary' => true, 'sort_order' => 0]);
        $supplier->serviceAreas()->attach($this->city->id);

        return $supplier;
    }

    private function customer(): User
    {
        $user = User::factory()->create();
        $user->assignRole('customer');

        return $user->fresh();
    }

    public function test_guest_gets_401(): void
    {
        $slug = $this->supplier()->slug;
        $this->getJson('/api/v1/me/favorites')->assertUnauthorized();
        $this->putJson("/api/v1/me/favorites/{$slug}")->assertUnauthorized();
        $this->deleteJson("/api/v1/me/favorites/{$slug}")->assertUnauthorized();
    }

    public function test_customer_saves_lists_and_removes(): void
    {
        $user = $this->customer();
        $supplier = $this->supplier();

        $this->actingAs($user)->putJson("/api/v1/me/favorites/{$supplier->slug}")->assertNoContent();
        $this->getJson('/api/v1/me/favorites')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.slug', $supplier->slug)
            ->assertJsonPath('data.0.available', true)
            ->assertJsonPath('data.0.supplier.slug', $supplier->slug)
            ->assertJsonPath('data.0.supplier.name', $supplier->name)
            ->assertJsonMissingPath('data.0.supplier.id')
            // Card relations that are not loaded are left out, not sent as {} (the app's schema expects lists).
            ->assertJsonMissingPath('data.0.supplier.services')
            ->assertJsonMissingPath('data.0.id');

        $this->deleteJson("/api/v1/me/favorites/{$supplier->slug}")->assertNoContent();
        $this->getJson('/api/v1/me/favorites')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_save_and_remove_are_idempotent(): void
    {
        $user = $this->customer();
        $supplier = $this->supplier();

        $this->actingAs($user)->putJson("/api/v1/me/favorites/{$supplier->slug}")->assertNoContent();
        $this->putJson("/api/v1/me/favorites/{$supplier->slug}")->assertNoContent();
        $this->assertSame(1, DB::table('favorites')->count());

        $this->deleteJson("/api/v1/me/favorites/{$supplier->slug}")->assertNoContent();
        $this->deleteJson("/api/v1/me/favorites/{$supplier->slug}")->assertNoContent();
        $this->assertSame(0, DB::table('favorites')->count());
    }

    public function test_cannot_save_unpublished_supplier(): void
    {
        $supplier = $this->supplier(published: false);
        $this->actingAs($this->customer())->putJson("/api/v1/me/favorites/{$supplier->slug}")->assertNotFound();
        $this->assertSame(0, DB::table('favorites')->count());
    }

    public function test_cannot_save_own_business(): void
    {
        $user = $this->customer();
        $supplier = $this->supplier();
        $supplier->members()->attach($user->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);

        $this->actingAs($user)->putJson("/api/v1/me/favorites/{$supplier->slug}")
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'OWN_BUSINESS');
        $this->assertSame(0, DB::table('favorites')->count());
    }

    public function test_unavailable_rows_show_no_details(): void
    {
        $user = $this->customer();
        $supplier = $this->supplier();
        $this->actingAs($user)->putJson("/api/v1/me/favorites/{$supplier->slug}")->assertNoContent();
        $supplier->forceFill(['status' => SupplierStatus::Unpublished])->save();

        $row = $this->getJson('/api/v1/me/favorites')->assertOk()->json('data.0');
        $this->assertSame(['available', 'saved_at', 'slug'], collect($row)->keys()->sort()->values()->all());
        $this->assertFalse($row['available']);

        $this->deleteJson("/api/v1/me/favorites/{$supplier->slug}")->assertNoContent();
        $this->assertSame(0, DB::table('favorites')->count());
    }

    public function test_deleted_supplier_stays_listed_without_details_and_can_be_removed(): void
    {
        $user = $this->customer();
        $supplier = $this->supplier();
        $this->actingAs($user)->putJson("/api/v1/me/favorites/{$supplier->slug}")->assertNoContent();
        $supplier->delete();

        $row = $this->getJson('/api/v1/me/favorites')->assertOk()->assertJsonCount(1, 'data')->json('data.0');
        $this->assertSame(['available', 'saved_at', 'slug'], collect($row)->keys()->sort()->values()->all());
        $this->assertFalse($row['available']);
        $this->getJson('/api/v1/me/export')->assertOk()->assertJsonPath('data.favorites.0.slug', $supplier->slug);

        $this->deleteJson("/api/v1/me/favorites/{$supplier->slug}")->assertNoContent();
        $this->assertSame(0, DB::table('favorites')->count());
        // A deleted supplier cannot be saved again.
        $this->putJson("/api/v1/me/favorites/{$supplier->slug}")->assertNotFound();
    }

    public function test_list_is_newest_first_and_isolated(): void
    {
        [$bea, $carlo] = [$this->customer(), $this->customer()];
        [$first, $second, $other] = [$this->supplier(), $this->supplier(), $this->supplier()];

        $this->actingAs($bea)->putJson("/api/v1/me/favorites/{$first->slug}")->assertNoContent();
        $this->travel(1)->minutes();
        $this->putJson("/api/v1/me/favorites/{$second->slug}")->assertNoContent();
        $this->actingAs($carlo)->putJson("/api/v1/me/favorites/{$other->slug}")->assertNoContent();

        $this->actingAs($bea)->getJson('/api/v1/me/favorites')
            ->assertOk()
            ->assertJsonPath('data.*.slug', [$second->slug, $first->slug]);
    }

    public function test_export_includes_favorites(): void
    {
        $user = $this->customer();
        $supplier = $this->supplier();
        $this->actingAs($user)->putJson("/api/v1/me/favorites/{$supplier->slug}")->assertNoContent();

        $this->getJson('/api/v1/me/export')
            ->assertOk()
            ->assertJsonPath('data.favorites.0.slug', $supplier->slug)
            ->assertJsonPath('data.favorites.0.name', $supplier->name)
            ->assertJsonStructure(['data' => ['favorites' => [['name', 'slug', 'saved_at']]]]);
    }

    public function test_purge_removes_favorites(): void
    {
        $user = $this->customer();
        $supplier = $this->supplier();
        $this->actingAs($user)->putJson("/api/v1/me/favorites/{$supplier->slug}")->assertNoContent();
        $user->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()])->save();

        $this->travel(31)->days();
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $this->assertSame(0, DB::table('favorites')->count());
    }
}
