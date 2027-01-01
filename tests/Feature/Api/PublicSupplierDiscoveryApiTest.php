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

    public function test_pages_keep_the_chosen_order(): void
    {
        $views = ['a' => 5, 'b' => 40, 'c' => 20, 'd' => 30, 'e' => 10];
        foreach ($views as $slug => $count) {
            $this->makePublicSupplier(['slug' => $slug])->forceFill(['views_30d' => $count])->save();
        }
        $page = fn (int $n) => $this->getJson("/api/v1/suppliers?sort=most_viewed&per_page=2&page={$n}")->assertOk()->assertJsonPath('meta.total', 5)->json('data.*.slug');

        $this->assertSame([['b', 'd'], ['c', 'e'], ['a']], [$page(1), $page(2), $page(3)]);
    }

    public function test_public_badges_are_factual_and_the_level_stays_private(): void
    {
        $supplier = $this->makePublicSupplier(['verification_status' => VerificationStatus::Verified, 'completeness_score' => 100,
            'published_at' => now()->subDays(3), 'last_activity_at' => null]);

        $list = $this->getJson('/api/v1/suppliers')->assertOk()->json('data.0');
        $this->assertSame(['verified', 'complete_profile', 'newcomer'], array_column($list['badges'], 'key'));
        $this->assertArrayNotHasKey('level', $list);

        $profile = $this->getJson('/api/v1/suppliers/'.$supplier->slug)->assertOk()->json('data');
        $this->assertSame('Published in the last 60 days.', collect($profile['badges'])->firstWhere('key', 'newcomer')['description']);
        $this->assertArrayNotHasKey('level', $profile);
        $this->assertArrayNotHasKey('completeness_score', $profile);
    }

    public function test_search_category_location_event_and_price_filters_work(): void
    {
        $match = $this->makePublicSupplier([
            'name' => 'Southern Lens Studio', 'tagline' => 'Wedding photography',
            'min_package_price' => '8500.00', 'verification_status' => VerificationStatus::Verified,
        ]);
        $this->makePublicSupplier(['name' => 'Budget Video Team', 'min_package_price' => '3500.00']);

        $match->eventTypes()->attach(EventType::where('slug', 'wedding')->value('id'));

        foreach (Supplier::whereNotNull('min_package_price')->get() as $priced) {
            $priced->packages()->forceCreate(['supplier_id' => $priced->id, 'name' => 'Package', 'price_type' => 'fixed', 'price_from' => $priced->min_package_price, 'is_active' => true]);
        }

        $this->getJson('/api/v1/suppliers?q=Southern')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', $match->slug);
        $this->getJson('/api/v1/suppliers?category=photography&location=kabankalan-city')->assertOk()
            ->assertJsonCount(2, 'data');
        $this->getJson('/api/v1/suppliers?event=wedding')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', $match->slug);
        $this->getJson('/api/v1/suppliers?max_price=5000')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Budget Video Team');
        $this->getJson('/api/v1/suppliers?min_price=3000&max_price=5000')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Budget Video Team');
        $this->assertNotContains('Budget Video Team', $this->getJson('/api/v1/suppliers?min_price=3501')->assertOk()->json('data.*.name'));
        $this->getJson('/api/v1/suppliers?min_price=abc')->assertUnprocessable();
        $this->getJson('/api/v1/suppliers?verified=1')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', $match->slug);
        $this->getJson('/api/v1/suppliers?verified=0')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Budget Video Team');
    }

    public function test_search_finds_suppliers_by_the_category_a_customer_names(): void
    {
        $make = function (string $name, string $category, ?string $tagline = null): Supplier {
            $supplier = Supplier::factory()->published()->create(['name' => $name, 'tagline' => $tagline, 'description' => 'We serve Kabankalan.']);
            $supplier->categories()->attach(SupplierCategory::where('slug', $category)->value('id'), ['is_primary' => true, 'sort_order' => 0]);
            $supplier->serviceAreas()->attach($this->city->id);

            return $supplier;
        };
        $make('Lens Studio', 'photography');
        $make('Reel Team', 'videography');
        $make('Aling Nena', 'catering');
        $make('Hacienda Hall', 'venues');
        $make('Bloom House', 'event-styling-florists');
        $make('Plan It', 'event-coordinators');
        $make('Glow', 'hair-makeup');
        $make('Chair Depot', 'rentals');
        $names = fn (string $q): array => collect($this->getJson('/api/v1/suppliers?q='.urlencode($q))->assertOk()->json('data'))->pluck('name')->sort()->values()->all();

        foreach ([
            'photographer' => 'Lens Studio', 'Photographers' => 'Lens Studio', 'photo' => 'Lens Studio', 'wedding photographer' => 'Lens Studio',
            'videographer' => 'Reel Team', 'caterer' => 'Aling Nena', 'cater' => 'Aling Nena', 'catering services' => 'Aling Nena', 'venue' => 'Hacienda Hall',
            'florist' => 'Bloom House', 'stylists' => 'Bloom House', 'event coordinator' => 'Plan It', 'make-up' => 'Glow', 'rental' => 'Chair Depot',
        ] as $q => $expected) {
            $this->assertSame([$expected], $names($q), $q);
        }
        // Ordinary words never match a category by accident.
        $this->assertSame([], $names('event'));
        $this->assertSame([], $names('unrelated words'));

        // A name that starts with the search still comes first, then the named category.
        $make('Photographer Pals Catering', 'catering');
        $this->assertSame(['Photographer Pals Catering', 'Lens Studio'], array_column($this->getJson('/api/v1/suppliers?q=photographer')->json('data'), 'name'));

        SupplierCategory::where('slug', 'venues')->update(['is_active' => false]);
        $this->assertSame([], $names('venue'));
    }

    public function test_search_understands_everyday_words_events_and_places(): void
    {
        $lens = $this->makePublicSupplier(['name' => 'Lens Studio']);
        $kitchen = Supplier::factory()->published()->create(['name' => 'Aling Nena']);
        $kitchen->categories()->attach(SupplierCategory::where('slug', 'catering')->value('id'), ['is_primary' => true, 'sort_order' => 0]);
        $kitchen->serviceAreas()->attach($this->city->id);
        $kitchen->eventTypes()->attach(EventType::where('slug', 'birthday')->value('id'));
        $lens->eventTypes()->attach(EventType::where('slug', 'wedding')->value('id'));
        $names = fn (string $q, string $path = 'suppliers'): array => collect($this->getJson("/api/v1/{$path}?q=".urlencode($q))->assertOk()->json('data'))->pluck('name')->sort()->values()->all();

        foreach ([
            'food' => ['Aling Nena'], 'pagkain' => ['Aling Nena'], 'litratista' => ['Lens Studio'],
            'birthday' => ['Aling Nena'], 'kasal' => ['Lens Studio'], 'weddings' => ['Lens Studio'],
            'Kabankalan' => ['Aling Nena', 'Lens Studio'], 'birthday in Kabankalan' => ['Aling Nena'],
            // The category decides once it is named, also when that supplier did not list the event.
            'birthday photographer' => ['Lens Studio'],
            'city' => [], 'other' => [],
        ] as $q => $expected) {
            $this->assertSame($expected, $names($q), $q);
        }

        EventType::where('slug', 'birthday')->update(['is_active' => false]);
        $this->assertSame([], $names('birthday'));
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
