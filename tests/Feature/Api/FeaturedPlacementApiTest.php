<?php

namespace Tests\Feature\Api;

use App\Models\AuditLog;
use App\Models\FeaturedPlacement;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Services\Billing\FeaturedPlacementService;
use App\Services\Billing\SubscriptionService;
use App\Services\Suppliers\SupplierProfileService;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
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
        $this->actingAs($this->admin)->postJson("/api/v1/admin/featured/{$placement}/end", ['reason' => 'Test ended'])->assertOk();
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

    public function test_ending_in_the_second_it_starts_keeps_a_valid_window(): void
    {
        $this->travelTo(now()->startOfSecond());
        $id = $this->place($this->premium($this->publicSupplier()), ['starts_at' => now()->toIso8601String()])->assertCreated()->json('data.id');
        $this->travelTo(now()->addMilliseconds(600));
        $this->postJson("/api/v1/admin/featured/{$id}/end", ['reason' => 'Test ended'])->assertOk();
        $placement = FeaturedPlacement::query()->sole();
        $this->assertTrue($placement->ends_at->greaterThan($placement->starts_at)); // MySQL refuses an empty window
    }

    public function test_a_deleted_business_ends_its_placements_frees_them_and_keeps_the_admin_list_open(): void
    {
        $this->freezeSecond();
        $supplier = $this->premium($this->publicSupplier());
        $this->place($supplier)->assertCreated();
        $this->place($supplier, ['starts_at' => now()->addDays(10)->toIso8601String(), 'ends_at' => now()->addDays(12)->toIso8601String()])->assertCreated();
        $long = ['starts_at' => now()->toIso8601String(), 'ends_at' => now()->addDays(20)->toIso8601String()];
        foreach (range(1, 2) as $i) {
            $this->place($this->premium($this->publicSupplier()), $long)->assertCreated();
        }
        $waiting = $this->premium($this->publicSupplier());
        $this->place($waiting, $long)->assertUnprocessable();

        app(SupplierProfileService::class)->delete($supplier, $this->admin);
        $this->actingAs($this->admin)->getJson('/api/v1/admin/featured')->assertOk()->assertJsonCount(2, 'data');
        $this->getJson('/api/v1/admin/featured?status=all')->assertOk()->assertJsonCount(4, 'data')->assertJsonFragment(['name' => $supplier->name]);
        $this->assertSame(['The business was deleted.'], AuditLog::where('action', 'featured.ended')->pluck('reason')->unique()->all());
        $this->assertSame(2, AuditLog::where('action', 'featured.ended')->count());
        // Both places, now and in 10 days, are free again.
        $this->place($waiting, $long)->assertCreated();
        $this->place($this->premium($this->publicSupplier()), $long)->assertUnprocessable();
    }

    public function test_places_that_follow_each_other_use_one_of_the_three_slots(): void
    {
        $this->freezeSecond();
        $window = fn (int $from, int $to) => ['starts_at' => now()->addDays($from)->toIso8601String(), 'ends_at' => now()->addDays($to)->toIso8601String()];
        foreach ([[0, 5], [5, 10], [10, 15], [0, 15]] as [$from, $to]) {
            $this->place($this->premium($this->publicSupplier()), $window($from, $to))->assertCreated();
        }
        $this->place($this->premium($this->publicSupplier()), $window(0, 15))->assertCreated(); // third at every moment
        $this->place($this->premium($this->publicSupplier()), $window(4, 6))->assertUnprocessable();
        $this->place($this->premium($this->publicSupplier()), $window(15, 20))->assertCreated();
    }

    public function test_a_place_sold_for_a_search_shows_there_even_when_general_places_fill_the_row(): void
    {
        foreach (range(1, 3) as $i) {
            $this->place($this->premium($this->publicSupplier()), ['starts_at' => now()->subDay()->toIso8601String()])->assertCreated();
        }
        $sold = $this->premium($this->publicSupplier());
        $this->place($sold, ['category' => 'photography'])->assertCreated();

        $this->getJson('/api/v1/featured?category=photography')->assertOk()->assertJsonCount(3, 'data')->assertJsonPath('data.0.supplier.slug', $sold->slug);
        $this->assertNotContains($sold->slug, $this->getJson('/api/v1/featured')->json('data.*.supplier.slug'));
    }

    public function test_a_deleted_business_never_takes_a_public_place_even_with_an_open_placement(): void
    {
        $gone = $this->premium($this->publicSupplier());
        $this->place($gone)->assertCreated();
        $gone->delete();

        $this->assertCount(0, app(FeaturedPlacementService::class)->live(null, null));
        $this->getJson('/api/v1/featured')->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($this->admin)->getJson('/api/v1/admin/featured')->assertOk()
            ->assertJsonPath('data.0.supplier.name', $gone->name)->assertJsonPath('data.0.showing', false);
    }

    public function test_the_admin_list_tells_which_placements_do_not_show_without_a_query_per_row(): void
    {
        $shown = $this->premium($this->publicSupplier());
        $lostPlan = $this->premium($this->publicSupplier());
        $offline = $this->premium($this->publicSupplier());
        $movedOn = $this->premium($this->publicSupplier());
        $this->place($shown, ['category' => 'photography'])->assertCreated();
        $this->place($movedOn, ['category' => 'photography'])->assertCreated();
        $this->place($lostPlan)->assertCreated();
        $this->place($offline)->assertCreated();
        app(SubscriptionService::class)->end($lostPlan->subscriptions()->sole(), $this->admin, 'Test ended');
        $offline->forceFill(['status' => 'unpublished'])->save();
        $movedOn->categories()->sync([SupplierCategory::where('slug', 'catering')->sole()->id => ['is_primary' => true, 'sort_order' => 0]]);

        $list = fn () => $this->actingAs($this->admin)->getJson('/api/v1/admin/featured')->assertOk()->json('data');
        $this->assertEquals([$shown->slug => true, $movedOn->slug => false, $lostPlan->slug => false, $offline->slug => false], array_column(array_map(
            fn (array $row) => ['slug' => $row['supplier']['slug'], 'showing' => $row['showing']], $list()), 'showing', 'slug'));

        $queries = function () use ($list) {
            $this->app->forgetScopedInstances(); // a new request starts without cached plans
            DB::enableQueryLog();
            DB::flushQueryLog();
            $list();

            return count(DB::getQueryLog());
        };
        $before = $queries();
        $this->place($this->premium($this->publicSupplier()))->assertCreated();
        $this->assertSame($before, $queries());
    }

    public function test_a_place_needs_a_reason_and_a_payment_reference_or_an_explicit_no_payment(): void
    {
        $supplier = $this->premium($this->publicSupplier());
        $this->place($supplier, ['reason' => ''])->assertUnprocessable()->assertJsonValidationErrors('reason', 'error.details');
        $this->place($supplier, ['no_payment' => false])->assertUnprocessable()->assertJsonValidationErrors('payment_reference', 'error.details');
        $this->place($supplier, ['payment_reference' => 'GC-12345'])->assertUnprocessable()->assertJsonValidationErrors('payment_reference', 'error.details');
        $this->assertSame(0, FeaturedPlacement::count());

        $this->place($supplier, ['no_payment' => false, 'payment_reference' => 'GC-12345', 'reason' => 'Paid for one week'])->assertCreated()
            ->assertJsonPath('data.payment_reference', 'GC-12345');
        $this->place($supplier, ['category' => 'photography', 'reason' => 'Launch gift'])->assertCreated()->assertJsonPath('data.payment_reference', null);
        $logs = AuditLog::where('action', 'featured.created')->orderBy('id')->get();
        $this->assertSame(['Paid for one week', 'Launch gift'], $logs->pluck('reason')->all());
        $this->assertSame([false, true], $logs->pluck('changes.without_payment')->all());
    }

    public function test_the_business_is_told_when_it_is_featured_and_why_a_place_ended(): void
    {
        $this->travelTo('2026-12-24 04:00:00');
        $supplier = $this->premium($this->publicSupplier(attributes: ['name' => 'Alpha Studio']));
        $member = $this->memberOf($supplier);
        $live = $this->place($supplier, ['category' => 'photography', 'reason' => 'Private admin note'])->assertCreated()->json('data.id');
        $later = $this->place($supplier, ['starts_at' => now()->addDays(10)->toIso8601String(), 'ends_at' => now()->addDays(12)->toIso8601String()])->assertCreated()->json('data.id');

        $notice = $member->notifications()->where('data->type', 'featured.scheduled')->get()->pluck('data.body')->first(fn ($body) => str_contains($body, 'December 24, 2026'));
        $photography = SupplierCategory::where('slug', 'photography')->sole()->name;
        $this->assertStringContainsString("in searches for {$photography}, from December 24, 2026 11:59 AM to December 31, 2026 12:00 PM (Philippine time), labeled Featured", $notice);
        $this->assertStringNotContainsString('Private admin note', $member->notifications()->get()->toJson());

        $this->postJson("/api/v1/admin/featured/{$live}/end")->assertUnprocessable();
        $this->postJson("/api/v1/admin/featured/{$live}/end", ['reason' => 'The payment was returned'])->assertOk();
        $this->postJson("/api/v1/admin/featured/{$live}/end", ['reason' => 'Pressed twice'])->assertOk();
        $this->postJson("/api/v1/admin/featured/{$later}/end", ['reason' => 'You asked for another week'])->assertOk();
        $this->assertEqualsCanonicalizing([
            ['Your featured place ended early', "The place in searches for {$photography}, from December 24, 2026 11:59 AM to December 31, 2026 12:00 PM (Philippine time) no longer shows. Reason: The payment was returned"],
            ['Your scheduled featured place was cancelled', 'The place in searches your business matches, from January 3, 2027 12:00 PM to January 5, 2027 12:00 PM (Philippine time) no longer shows. Reason: You asked for another week'],
        ], $member->notifications()->where('data->type', 'featured.ended')->get()->map(fn ($n) => [$n->data['title'], $n->data['body']])->all());
        $this->assertSame(2, AuditLog::where('action', 'featured.ended')->whereNotNull('reason')->count());
    }

    private function premium(Supplier $supplier): Supplier
    {
        app(SubscriptionService::class)->grant($supplier, SubscriptionPlan::where('code', 'premium')->sole(), $this->admin, 30, 'Test plan');

        return $supplier;
    }

    private function place(Supplier $supplier, array $overrides = [])
    {
        return $this->actingAs($this->admin)->postJson('/api/v1/admin/featured', [
            'supplier' => $supplier->slug, 'starts_at' => now()->subMinute()->toIso8601String(), 'ends_at' => now()->addDays(7)->toIso8601String(), 'reason' => 'Test place', 'no_payment' => true, ...$overrides,
        ]);
    }
}
