<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\EventType;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TaxonomyApiTest extends TestCase
{
    use RefreshDatabase;

    private Location $province;

    private Location $kabankalan;

    private Location $himamaylan;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SupplierCategorySeeder::class, EventTypeSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);

        // Fake PSGC codes (99…): tests never depend on real codes (KI-008).
        $this->province = $this->location('Negros Occidental', 'negros-occidental', LocationType::Province, true);
        $this->kabankalan = $this->location('City of Kabankalan', 'kabankalan-city', LocationType::City, true, $this->province);
        $this->himamaylan = $this->location('City of Himamaylan', 'himamaylan-city', LocationType::City, false, $this->province);
    }

    private function location(string $name, string $slug, LocationType $type, bool $active, ?Location $parent = null): Location
    {
        static $code = 9900000000;

        $location = new Location;
        $location->forceFill([
            'name' => $name, 'slug' => $slug, 'type' => $type, 'is_active' => $active,
            'psgc_code' => (string) $code++, 'parent_id' => $parent?->id, 'province_id' => $parent?->id,
        ])->save();

        return $location;
    }

    private function userWithRole(string $role): User
    {
        $user = User::factory()->withTwoFactor()->create();
        $user->assignRole($role);

        return $user;
    }

    private function publishedSupplierIn(SupplierCategory $category): Supplier
    {
        $supplier = Supplier::factory()->published()->create();
        $supplier->categories()->attach($category->id, ['is_primary' => true, 'sort_order' => 0]);
        $supplier->serviceAreas()->attach($this->kabankalan->id);

        return $supplier;
    }

    // ---------- public ----------

    public function test_public_categories_list_only_active_ones_with_real_counts(): void
    {
        $photography = SupplierCategory::where('slug', 'photography')->firstOrFail();
        SupplierCategory::where('slug', 'catering')->update(['is_active' => false]);
        $this->publishedSupplierIn($photography);
        Supplier::factory()->create()->categories()->attach($photography->id); // draft: not counted

        $response = $this->getJson('/api/v1/categories')->assertOk();

        $slugs = collect($response->json('data'))->pluck('slug');
        $this->assertCount(12, $slugs);
        $this->assertNotContains('catering', $slugs);
        $this->assertSame(1, collect($response->json('data'))->firstWhere('slug', 'photography')['published_supplier_count']);
        $this->assertSame(0, collect($response->json('data'))->firstWhere('slug', 'videography')['published_supplier_count']);
        $this->assertArrayNotHasKey('id', $response->json('data.0'));
    }

    public function test_category_page_is_404_when_inactive_or_empty(): void
    {
        $photography = SupplierCategory::where('slug', 'photography')->firstOrFail();

        $this->getJson('/api/v1/categories/photography')->assertNotFound()->assertJsonPath('error.code', 'NOT_FOUND');

        $this->publishedSupplierIn($photography);
        $this->getJson('/api/v1/categories/photography')->assertOk()->assertJsonPath('data.published_supplier_count', 1);

        $photography->update(['is_active' => false]);
        $this->getJson('/api/v1/categories/photography')->assertNotFound();
        $this->getJson('/api/v1/categories/does-not-exist')->assertNotFound();
    }

    public function test_public_event_types_hide_inactive_ones(): void
    {
        EventType::where('slug', 'wedding')->update(['is_active' => false]);

        $slugs = collect($this->getJson('/api/v1/event-types')->assertOk()->json('data'))->pluck('slug');

        $this->assertCount(7, $slugs);
        $this->assertNotContains('wedding', $slugs);
    }

    public function test_public_locations_show_only_active_places_and_filter(): void
    {
        $all = collect($this->getJson('/api/v1/locations')->assertOk()->json('data'))->pluck('slug');
        $this->assertEqualsCanonicalizing(['negros-occidental', 'kabankalan-city'], $all->all());

        $this->getJson('/api/v1/locations?type=city')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.slug', 'kabankalan-city')
            ->assertJsonPath('data.0.parent.slug', 'negros-occidental');
        $this->getJson('/api/v1/locations?parent=negros-occidental')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/locations?type=planet')->assertUnprocessable();

        $this->getJson('/api/v1/locations/kabankalan-city')->assertOk()->assertJsonPath('data.name', 'City of Kabankalan');
        $this->getJson('/api/v1/locations/himamaylan-city')->assertNotFound();
    }

    // ---------- admin: access ----------

    public function test_admin_taxonomy_requires_the_taxonomy_permission(): void
    {
        $this->getJson('/api/v1/admin/categories')->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');

        $this->actingAs($this->userWithRole('supplier'))
            ->getJson('/api/v1/admin/categories')->assertForbidden()->assertJsonPath('error.code', 'FORBIDDEN');
        $this->actingAs($this->userWithRole('supplier'))
            ->postJson('/api/v1/admin/categories', ['name' => 'Drones'])->assertForbidden();

        $this->actingAs($this->userWithRole('admin'))->getJson('/api/v1/admin/categories')->assertOk()->assertJsonCount(13, 'data');
        $this->actingAs($this->userWithRole('super_admin'))->getJson('/api/v1/admin/locations')->assertOk()->assertJsonCount(3, 'data');
    }

    public function test_suspended_admin_is_refused(): void
    {
        $admin = $this->userWithRole('admin');
        $admin->forceFill(['status' => UserStatus::Suspended])->save();

        $this->actingAs($admin)->getJson('/api/v1/admin/categories')->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_SUSPENDED');
    }

    // ---------- admin: categories ----------

    public function test_admin_creates_a_category_with_a_generated_slug_and_audit_entry(): void
    {
        $admin = $this->userWithRole('admin');

        $this->actingAs($admin)->postJson('/api/v1/admin/categories', [
            'name' => '  Photo Booths ', 'icon_key' => 'camera', 'description' => '',
        ])->assertCreated()
            ->assertJsonPath('data.slug', 'photo-booths')
            ->assertJsonPath('data.name', 'Photo Booths')
            ->assertJsonPath('data.description', null)
            ->assertJsonPath('data.is_active', true);

        $log = AuditLog::where('action', 'taxonomy.category.created')->sole();
        $this->assertSame($admin->id, $log->actor_user_id);
        $this->assertSame('admin', $log->actor_role);

        // Same name again gets a distinct slug.
        $this->actingAs($admin)->postJson('/api/v1/admin/categories', ['name' => 'Photo Booths'])
            ->assertCreated()->assertJsonPath('data.slug', 'photo-booths-2');
    }

    public function test_admin_category_validation(): void
    {
        $this->actingAs($this->userWithRole('admin'))->postJson('/api/v1/admin/categories', [
            'name' => '', 'slug' => 'Bad Slug!', 'icon_key' => 'Not An Icon',
        ])->assertUnprocessable()
            ->assertJsonPath('error.code', 'VALIDATION_ERROR')
            ->assertJsonPath('error.details.name.0', 'Enter a name.')
            ->assertJsonPath('error.details.slug.0', 'Use lowercase letters, numbers and single hyphens only, for example event-styling.')
            ->assertJsonStructure(['error' => ['details' => ['icon_key']]]);

        $this->actingAs($this->userWithRole('admin'))->postJson('/api/v1/admin/categories', ['name' => 'Again', 'slug' => 'photography'])
            ->assertUnprocessable()->assertJsonPath('error.details.slug.0', 'This URL name is already used. Choose another one.');
    }

    public function test_admin_updates_and_deactivates_a_category_but_cannot_change_its_slug(): void
    {
        $admin = $this->userWithRole('admin');

        $this->actingAs($admin)->patchJson('/api/v1/admin/categories/photography', [
            'name' => 'Photo & Film', 'slug' => 'hacked', 'is_active' => false,
        ])->assertOk()
            ->assertJsonPath('data.slug', 'photography')
            ->assertJsonPath('data.name', 'Photo & Film')
            ->assertJsonPath('data.is_active', false);

        $log = AuditLog::where('action', 'taxonomy.category.updated')->sole();
        $this->assertSame(['name' => 'Photography', 'is_active' => true], $log->changes['before']);
        $this->assertSame(['name' => 'Photo & Film', 'is_active' => false], $log->changes['after']);

        // Inactive categories are still listed for admins.
        $this->actingAs($admin)->getJson('/api/v1/admin/categories')->assertJsonCount(13, 'data');
    }

    public function test_admin_sees_how_many_published_suppliers_hiding_would_take_offline(): void
    {
        $admin = $this->userWithRole('admin');
        $photography = SupplierCategory::where('slug', 'photography')->sole();
        $catering = SupplierCategory::where('slug', 'catering')->sole();
        $venues = SupplierCategory::where('slug', 'venues')->sole();
        $venues->update(['is_active' => false]);

        $this->publishedSupplierIn($photography);
        // Its other category is inactive, so it does not keep the business visible.
        $this->publishedSupplierIn($photography)->categories()->attach($venues->id, ['is_primary' => false, 'sort_order' => 1]);
        $both = $this->publishedSupplierIn($photography);
        $both->categories()->attach($catering->id, ['is_primary' => false, 'sort_order' => 1]);
        $both->serviceAreas()->attach($this->province->id);
        // One place counts, but an open one hidden by the plan would take its spot (BR-062): it stays visible. Not offline.
        $spare = $this->publishedSupplierIn($photography);
        $spare->allServiceAreas()->attach($this->province->id, ['hidden_by_plan' => true]);
        // Not visible today, so hiding the category changes nothing for these.
        $this->publishedSupplierIn($photography)->forceFill(['status' => 'draft'])->save();
        $this->publishedSupplierIn($photography)->forceFill(['facebook_url' => null])->save();

        $categories = collect($this->actingAs($admin)->getJson('/api/v1/admin/categories')->assertOk()->json('data'))->keyBy('slug');
        $this->assertSame([6, 3], [$categories['photography']['supplier_count'], $categories['photography']['offline_if_hidden_count']]);
        $this->assertSame(0, $categories['catering']['offline_if_hidden_count']);
        $this->assertSame(0, $categories['venues']['offline_if_hidden_count']);
        $places = collect($this->actingAs($admin)->getJson('/api/v1/admin/locations')->assertOk()->json('data'))->keyBy('slug');
        $this->assertSame([6, 2], [$places['kabankalan-city']['supplier_count'], $places['kabankalan-city']['offline_if_hidden_count']]);
        $this->assertSame(0, $places['negros-occidental']['offline_if_hidden_count']);

        // The count is what really happens.
        $this->assertSame(4, Supplier::query()->publiclyEligible()->count());
        $this->actingAs($admin)->patchJson('/api/v1/admin/categories/photography', ['is_active' => false])->assertOk()->assertJsonPath('data.offline_if_hidden_count', 0);
        $this->assertSame(1, Supplier::query()->publiclyEligible()->count());
    }

    public function test_admin_cannot_delete_a_category_in_use_but_can_delete_an_unused_one(): void
    {
        $admin = $this->userWithRole('admin');
        $this->publishedSupplierIn(SupplierCategory::where('slug', 'photography')->firstOrFail());

        $this->actingAs($admin)->deleteJson('/api/v1/admin/categories/photography')
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'TAXONOMY_IN_USE')
            ->assertJsonPath('error.details.supplier_count', 1);
        $this->assertDatabaseHas('supplier_categories', ['slug' => 'photography']);

        $this->actingAs($admin)->deleteJson('/api/v1/admin/categories/videography')->assertNoContent();
        $this->assertDatabaseMissing('supplier_categories', ['slug' => 'videography']);
        $this->assertSame(1, AuditLog::where('action', 'taxonomy.category.deleted')->count());
    }

    // ---------- admin: event types ----------

    public function test_admin_manages_event_types(): void
    {
        $admin = $this->userWithRole('admin');

        $this->actingAs($admin)->postJson('/api/v1/admin/event-types', ['name' => 'Reunion'])
            ->assertCreated()->assertJsonPath('data.slug', 'reunion');
        $this->actingAs($admin)->patchJson('/api/v1/admin/event-types/reunion', ['is_active' => false, 'sort_order' => 50])
            ->assertOk()->assertJsonPath('data.is_active', false)->assertJsonPath('data.sort_order', 50);

        $supplier = Supplier::factory()->create();
        $supplier->eventTypes()->attach(EventType::where('slug', 'wedding')->value('id'));
        $this->actingAs($admin)->deleteJson('/api/v1/admin/event-types/wedding')->assertStatus(409);
        $this->actingAs($admin)->deleteJson('/api/v1/admin/event-types/reunion')->assertNoContent();

        $this->assertSame(
            ['taxonomy.event_type.created', 'taxonomy.event_type.updated', 'taxonomy.event_type.deleted'],
            AuditLog::orderBy('id')->pluck('action')->all(),
        );
    }

    // ---------- admin: locations ----------

    public function test_admin_activates_a_location_but_cannot_rename_or_add_one(): void
    {
        $admin = $this->userWithRole('admin');

        $this->actingAs($admin)->getJson('/api/v1/admin/locations?active=0')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', 'himamaylan-city');
        $this->actingAs($admin)->getJson('/api/v1/admin/locations?q=kaban')->assertJsonCount(1, 'data');

        $this->actingAs($admin)->patchJson('/api/v1/admin/locations/himamaylan-city', [
            'is_active' => true, 'name' => 'Renamed', 'psgc_code' => '1', 'reason' => 'Decided by the owner', 'costs_confirmed' => true, 'gate_confirmed' => true,
        ])->assertOk()
            ->assertJsonPath('data.is_active', true)
            ->assertJsonPath('data.name', 'City of Himamaylan');

        $entry = AuditLog::where('action', 'taxonomy.location.updated')->sole();
        $this->assertEquals(['before' => ['is_active' => false], 'after' => ['is_active' => true]], array_diff_key($entry->changes, ['gate' => 0]));
        $this->assertSame(['Decided by the owner', false], [$entry->reason, $entry->changes['gate']['met']]);
        $this->getJson('/api/v1/locations/himamaylan-city')->assertOk();

        $this->actingAs($admin)->postJson('/api/v1/admin/locations', ['name' => 'Cebu City'])->assertStatus(405);
    }
}
