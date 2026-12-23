<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Models\EventType;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PublicSupplierDiscoveryApiTest extends TestCase
{
    use RefreshDatabase;

    private SupplierCategory $category;

    private Location $province;

    private Location $city;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([SupplierCategorySeeder::class, EventTypeSeeder::class]);
        $this->category = SupplierCategory::where('slug', 'photography')->firstOrFail();
        $this->province = $this->makeLocation('Negros Occidental', 'negros-occidental', LocationType::Province);
        $this->city = $this->makeLocation('City of Kabankalan', 'kabankalan-city', LocationType::City, $this->province);
    }

    private function makeLocation(string $name, string $slug, LocationType $type, ?Location $parent = null): Location
    {
        static $code = 9910000000;
        $location = new Location;
        $location->forceFill([
            'name' => $name, 'slug' => $slug, 'type' => $type,
            'is_active' => true, 'psgc_code' => (string) $code++,
            'parent_id' => $parent?->id, 'province_id' => $parent?->id,
        ])->save();

        return $location;
    }

    private function makePublicSupplier(array $attributes = []): Supplier
    {
        $supplier = Supplier::factory()->published()->create($attributes);
        $supplier->categories()->attach($this->category->id, ['is_primary' => true, 'sort_order' => 0]);
        $supplier->serviceAreas()->attach($this->city->id);

        return $supplier;
    }

    public function test_directory_returns_only_published_eligible_suppliers_and_paginates(): void
    {
        $visible = $this->makePublicSupplier(['name' => 'Kabankalan Lens Studio']);
        Supplier::factory()->create(['name' => 'Draft Photography']); // Not published.
        $this->getJson('/api/v1/suppliers')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.slug', $visible->slug)
            ->assertJsonStructure(['data', 'links', 'meta' => ['current_page', 'per_page', 'total']]);
    }

    public function test_search_category_location_event_and_price_filters_work(): void
    {
        $match = $this->makePublicSupplier([
            'name' => 'Southern Lens Studio', 'tagline' => 'Wedding photography',
            'min_package_price' => '8500.00', 'verification_status' => VerificationStatus::Verified,
        ]);
        $this->makePublicSupplier(['name' => 'Budget Video Team', 'min_package_price' => '3500.00']);

        $match->eventTypes()->attach(EventType::where('slug', 'wedding')->value('id'));

        $this->getJson('/api/v1/suppliers?q=Southern')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', $match->slug);
        $this->getJson('/api/v1/suppliers?category=photography&location=kabankalan-city')->assertOk()
            ->assertJsonCount(2, 'data');
        $this->getJson('/api/v1/suppliers?event=wedding')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', $match->slug);
        $this->getJson('/api/v1/suppliers?max_price=5000')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Budget Video Team');
        $this->getJson('/api/v1/suppliers?verified=1')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', $match->slug);
        $this->getJson('/api/v1/suppliers?verified=0')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Budget Video Team');
    }

    public function test_category_and_location_listing_endpoints_are_scoped(): void
    {
        $supplier = $this->makePublicSupplier();
        $this->getJson('/api/v1/categories/photography/suppliers')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', $supplier->slug);
        $this->getJson('/api/v1/locations/kabankalan-city/suppliers')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', $supplier->slug);
        $this->getJson('/api/v1/categories/not-a-category/suppliers')->assertNotFound();
    }

    public function test_the_profile_carries_the_active_inquiry_consent_and_lists_do_not(): void
    {
        $supplier = $this->makePublicSupplier();
        $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk()->assertJsonPath('data.inquiry_consent', null);

        $this->seed(ConsentTextSeeder::class);
        $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk()
            ->assertJsonPath('data.inquiry_consent', ConsentTextSeeder::TEXTS['inquiry.share_with_supplier']);
        $this->assertArrayNotHasKey('inquiry_consent', $this->getJson('/api/v1/suppliers')->assertOk()->json('data.0'));
    }

    public function test_supplier_detail_is_publicly_allowlisted_and_hidden_for_ineligible_statuses(): void
    {
        $supplier = $this->makePublicSupplier([
            'name' => 'Public Lens', 'public_email' => 'hello@example.test',
            'public_phone' => '+639171234567', 'address_line' => 'Private street',
            'show_address' => false, 'status_reason' => 'internal moderation note',
        ]);

        $response = $this->getJson('/api/v1/suppliers/'.$supplier->slug)->assertOk()
            ->assertJsonPath('data.name', 'Public Lens')
            ->assertJsonPath('data.contact.email', 'hello@example.test')
            ->assertJsonPath('data.contact.address', null);
        foreach (['id', 'status_reason', 'created_by_user_id', 'views_30d', 'completeness_score'] as $hidden) {
            $this->assertArrayNotHasKey($hidden, $response->json('data'));
        }

        $supplier->forceFill(['status' => SupplierStatus::Suspended])->save();
        $this->getJson('/api/v1/suppliers/'.$supplier->slug)->assertNotFound();
    }

    public function test_filters_are_validated_and_page_size_is_capped(): void
    {
        $this->getJson('/api/v1/suppliers?sort=made-up')->assertUnprocessable();
        $this->getJson('/api/v1/suppliers?per_page=51')->assertUnprocessable();
        $this->getJson('/api/v1/suppliers?q=x')->assertUnprocessable();
    }
}
