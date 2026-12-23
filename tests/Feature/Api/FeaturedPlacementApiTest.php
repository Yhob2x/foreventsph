<?php

namespace Tests\Feature\Api;

use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Services\Billing\SubscriptionService;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** WP-4.4: labeled placements above organic results; organic order never changes (§2.2, P4-7). */
class FeaturedPlacementApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
        $this->admin = User::factory()->create();
        $this->admin->assignRole('admin');
    }

    public function test_only_premium_published_businesses_are_featured_and_organic_order_is_unchanged(): void
    {
        $first = $this->publicSupplier(attributes: ['name' => 'Alpha Studio', 'completeness_score' => 90]);
        $paying = $this->publicSupplier(attributes: ['name' => 'Zeta Studio', 'completeness_score' => 10]);
        $organic = $this->getJson('/api/v1/suppliers')->assertOk()->json('data.*.name');

        $this->place($paying)->assertUnprocessable(); // Free plan: not eligible.
        $this->premium($paying);
        $this->place($paying, ['label' => 'Sponsored'])->assertCreated()->assertJsonPath('data.label', 'Sponsored');
        $this->place($paying)->assertUnprocessable(); // Already featured here at that time.

        $this->getJson('/api/v1/featured')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.label', 'Sponsored')->assertJsonPath('data.0.supplier.slug', $paying->slug);
        $this->assertSame($organic, $this->getJson('/api/v1/suppliers')->json('data.*.name'));
        $this->assertSame('Alpha Studio', $organic[0]);

        // Losing the plan or publication removes it from the slot.
        app(SubscriptionService::class)->end($paying->subscriptions()->sole(), $this->admin, 'Test ended');
        $this->getJson('/api/v1/featured')->assertOk()->assertJsonCount(0, 'data');
        $this->assertNotNull($first);
    }

    public function test_placements_follow_the_search_scope_and_at_most_three_share_a_place(): void
    {
        $scoped = $this->premium($this->publicSupplier());
        $photography = SupplierCategory::where('slug', 'photography')->sole();
        $this->place($scoped, ['category' => 'photography'])->assertCreated();
        $this->getJson('/api/v1/featured')->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/featured?category=photography')->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/featured?category=no-such-category')->assertOk()->assertJsonCount(0, 'data');

        foreach (range(1, 2) as $i) {
            $this->place($this->premium($this->publicSupplier()), ['category' => 'photography'])->assertCreated();
        }
        $this->place($this->premium($this->publicSupplier()), ['category' => 'photography'])->assertUnprocessable();
        $this->getJson("/api/v1/featured?category={$photography->slug}")->assertJsonCount(3, 'data');

        $placement = $this->actingAs($this->admin)->getJson('/api/v1/admin/featured')->assertOk()->json('data.0.id');
        $this->actingAs($this->admin)->postJson("/api/v1/admin/featured/{$placement}/end")->assertOk();
        $this->getJson('/api/v1/featured?category=photography')->assertJsonCount(2, 'data');
    }

    public function test_a_placement_without_a_category_shows_only_on_searches_the_business_matches(): void
    {
        $photographer = $this->premium($this->publicSupplier());
        $caterer = $this->premium($this->publicSupplier());
        $caterer->categories()->sync([SupplierCategory::where('slug', 'catering')->sole()->id => ['is_primary' => true, 'sort_order' => 0]]);
        $this->place($photographer)->assertCreated();
        $this->place($caterer)->assertCreated();

        $this->getJson('/api/v1/featured?category=catering')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.supplier.slug', $caterer->slug);
        $this->getJson('/api/v1/featured')->assertOk()->assertJsonCount(2, 'data');
    }

    public function test_times_with_a_manila_offset_are_stored_as_the_same_instant(): void
    {
        $supplier = $this->premium($this->publicSupplier());
        $start = now()->subMinutes(5)->setTimezone('Asia/Manila');
        $this->place($supplier, ['starts_at' => $start->format('Y-m-d\\TH:i:sP'), 'ends_at' => $start->copy()->addDay()->format('Y-m-d\\TH:i:sP')])->assertCreated()
            ->assertJsonPath('data.starts_at', $start->copy()->utc()->toIso8601String());
        $this->getJson('/api/v1/featured')->assertJsonCount(1, 'data');
    }

    private function premium(Supplier $supplier): Supplier
    {
        app(SubscriptionService::class)->grant($supplier, SubscriptionPlan::where('code', 'premium')->sole(), $this->admin, 30, 'Test plan');

        return $supplier;
    }

    private function place(Supplier $supplier, array $overrides = [])
    {
        return $this->actingAs($this->admin)->postJson('/api/v1/admin/featured', [
            'supplier' => $supplier->slug, 'starts_at' => now()->subMinute()->toIso8601String(), 'ends_at' => now()->addDays(7)->toIso8601String(), ...$overrides,
        ]);
    }
}
