<?php

namespace Tests\Feature;

use App\Enums\LocationType;
use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\FeaturedPlacement;
use App\Models\Location;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Services\Rankings\SupplierRankingService;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Public supplier rankings (owner request 2026-12-24): order, windows, minimum sample, eligibility and privacy. */
class SupplierRankingTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // 20 January 2027, noon in Manila.
        $this->travelTo(Carbon::parse('2027-01-20 04:00:00', 'UTC'));
    }

    /** Appreciations by new, counted accounts (verified email, 30 days old). */
    private function appreciate(PortfolioItem $item, int $count, string $ago = '1 day', array $user = []): void
    {
        $at = now()->sub($ago);
        foreach (User::factory()->count($count)->create(['created_at' => now()->subDays(30), ...$user]) as $user) {
            DB::table('portfolio_appreciations')->insert(['user_id' => $user->id, 'portfolio_item_id' => $item->id, 'created_at' => $at, 'updated_at' => $at]);
        }
    }

    private function views(Supplier $supplier, string $date, int $views): void
    {
        DB::table('supplier_daily_stats')->insert(['supplier_id' => $supplier->id, 'stat_date' => $date, 'profile_views' => $views, 'created_at' => now(), 'updated_at' => now()]);
    }

    /** @return list<Supplier> */
    private function suppliers(int $count, array $attributes = []): array
    {
        return array_map(fn () => $this->publicSupplier(true, $attributes), range(1, $count));
    }

    /** @return array<string, mixed> the page props */
    private function page(string $url): array
    {
        $props = [];
        $this->get($url)->assertOk()->assertInertia(function (AssertableInertia $page) use (&$props) {
            $props = $page->toArray()['props'];
        });

        return $props;
    }

    private function slugs(string $url): array
    {
        return array_column($this->page($url)['entries'], 'slug');
    }

    public function test_most_appreciated_orders_by_last_90_days_then_response_rate_then_earlier_published(): void
    {
        [$a, $b, $c, $d, $e] = $this->suppliers(5);
        $b->forceFill(['response_rate' => 0.9])->save();
        $c->forceFill(['response_rate' => null, 'published_at' => now()->subYear()])->save();
        $d->forceFill(['response_rate' => null, 'published_at' => now()->subMonth()])->save();
        $this->appreciate($this->publicPhoto($a), 5);
        $this->appreciate($this->publicPhoto($a), 9, '100 days'); // outside the window
        foreach ([$b, $c, $d] as $tied) {
            $this->appreciate($this->publicPhoto($tied), 2);
        }
        $this->appreciate($this->publicPhoto($e, ['visibility' => 'hidden']), 7); // not public work

        $props = $this->page('/rankings/top');
        $this->assertSame([$a->slug, $b->slug, $c->slug, $d->slug], array_column($props['entries'], 'slug'));
        $this->assertSame([1, 2, 3, 4], array_column($props['entries'], 'rank'));
        $this->assertSame('Most appreciated suppliers, last 90 days', $props['title']);
        // The hub names only lists with a supplier on them: nobody viewed or saved anything here.
        $keys = array_column($this->page('/rankings')['lists'], 'key');
        $this->assertContains('top', $keys);
        $this->assertNotContains('most-viewed', $keys);
        $this->assertTrue($this->page('/')['hasRankings']);
    }

    public function test_fewer_than_five_eligible_suppliers_show_no_list(): void
    {
        $suppliers = $this->suppliers(4);
        $this->publicSupplier(false); // draft: not eligible
        $this->publicSupplier(true, ['status' => 'suspended']);
        $this->appreciate($this->publicPhoto($suppliers[0]), 3);

        $props = $this->page('/rankings/top');
        $this->assertSame(4, $props['eligible']);
        $this->assertSame([], $props['entries']);
        $this->assertSame([], $this->page('/rankings')['lists']);
        $this->assertFalse($this->page('/')['hasRankings']);
    }

    public function test_suspended_suppliers_are_left_out_and_paid_placement_changes_nothing(): void
    {
        [$a, $b] = $this->suppliers(5);
        $suspended = $this->publicSupplier(true);
        $this->appreciate($this->publicPhoto($a), 3);
        $this->appreciate($this->publicPhoto($b), 1);
        $this->appreciate($this->publicPhoto($suspended), 9);
        $suspended->forceFill(['status' => 'suspended'])->save();
        FeaturedPlacement::forceCreate(['ulid' => (string) Str::ulid(), 'supplier_id' => $b->id, 'starts_at' => now()->subDay(), 'ends_at' => now()->addDay()]);

        $this->assertSame([$a->slug, $b->slug], $this->slugs('/rankings/top'));
    }

    public function test_category_and_town_filters_and_hub_show_only_places_with_five_suppliers(): void
    {
        $here = $this->suppliers(5);
        $town = Location::forceCreate(['name' => 'Himamaylan', 'slug' => 'himamaylan-city', 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9920000001']);
        $away = Supplier::factory()->published()->create();
        $away->categories()->attach(SupplierCategory::where('slug', 'photography')->value('id'), ['is_primary' => true, 'sort_order' => 0]);
        $away->serviceAreas()->attach($town->id);
        $this->appreciate($this->publicPhoto($away), 9);
        $this->appreciate($this->publicPhoto($here[0]), 1);

        $this->assertSame([$away->slug, $here[0]->slug], $this->slugs('/rankings/top?category=photography'));
        $this->assertSame([$here[0]->slug], $this->slugs('/rankings/top?town=kabankalan-city'));
        $props = $this->page('/rankings/top?category=photography&town=kabankalan-city');
        $this->assertSame('Most appreciated photography suppliers in City of Kabankalan, last 90 days', $props['title']);
        $this->assertSame([], $this->page('/rankings/top?town=himamaylan-city')['entries']);
        $this->get('/rankings/top?town=nowhere')->assertNotFound();
        $this->get('/rankings/top?category=nothing')->assertNotFound();
        $this->get('/rankings/best')->assertNotFound();

        $hub = $this->page('/rankings');
        $this->assertSame(['photography'], array_column($hub['categories'], 'slug'));
        $this->assertSame(['kabankalan-city'], array_column($hub['towns'], 'slug'));
        $this->assertSame([['category' => 'photography', 'town' => 'kabankalan-city']], $hub['pairs']);
    }

    public function test_rising_compares_manila_months_with_minimum_views_and_base(): void
    {
        $old = ['published_at' => now()->subDays(60)];
        [$doubled, $tripled, $tinyBase, $fewViews, $flat] = $this->suppliers(5, $old);
        $new = $this->publicSupplier(true, ['published_at' => now()->subDays(10)]);
        foreach ([[$doubled, 20, 40], [$tripled, 10, 30], [$tinyBase, 5, 100], [$fewViews, 5, 19], [$flat, 30, 30], [$new, 10, 90]] as [$supplier, $last, $current]) {
            $this->views($supplier, '2026-12-31', $last); // last Manila day of December
            $this->views($supplier, '2027-01-01', $current);
        }
        $this->views($doubled, '2026-11-30', 500); // two months ago: not counted

        $this->assertSame([$tripled->slug, $doubled->slug], $this->slugs('/rankings/rising'));

        // Views from a paid place do not lift anyone (BR-251).
        DB::table('supplier_daily_stats')->where('supplier_id', $tripled->id)->where('stat_date', '2027-01-01')->update(['featured_views' => 15]);
        SupplierRankingService::forgetCached();
        $this->assertSame([$doubled->slug], $this->slugs('/rankings/rising'));
    }

    public function test_most_viewed_ranks_without_sending_view_counts(): void
    {
        [$a, $b] = $this->suppliers(5);
        $a->forceFill(['views_30d' => 120])->save();
        $b->forceFill(['views_30d' => 300])->save();

        $props = $this->page('/rankings/most-viewed');
        $this->assertSame([$b->slug, $a->slug], array_column($props['entries'], 'slug'));
        $this->assertSame(['rank', 'slug', 'name', 'category', 'town', 'logo_url', 'photos'], array_keys($props['entries'][0]));
        $this->assertNotContains(300, $props['entries'][0]);
    }

    public function test_most_engaged_adds_appreciations_and_saves_of_the_last_30_days(): void
    {
        [$a, $b, $c] = $this->suppliers(5);
        $a->forceFill(['published_at' => now()->subDays(5)])->save();
        $c->forceFill(['published_at' => now()->subDays(50)])->save();
        $this->appreciate($this->publicPhoto($a), 4);
        $this->appreciate($this->publicPhoto($a), 5, '40 days');
        $this->appreciate($this->publicPhoto($b), 1);
        foreach (User::factory()->count(3)->create(['created_at' => now()->subDays(60)]) as $i => $user) {
            DB::table('favorites')->insert(['user_id' => $user->id, 'supplier_id' => $b->id, 'created_at' => now()->subDays($i === 0 ? 31 : 2), 'updated_at' => now()]);
        }
        $this->appreciate($this->publicPhoto($c), 1);
        DB::table('favorites')->insert(['user_id' => User::factory()->create(['created_at' => now()->subDays(30)])->id, 'supplier_id' => $c->id, 'created_at' => now(), 'updated_at' => now()]);

        // b: 2 saves + sqrt(1) = 3; a: sqrt(4) = 2; c: sqrt(1) + 1 save = 2 and on foreventsPh longer than a.
        $this->assertSame([$b->slug, $c->slug, $a->slug], $this->slugs('/rankings/most-engaged'));
    }

    public function test_fair_counting_one_per_member_per_week_old_verified_accounts_and_not_own_team(): void
    {
        [$a, $b] = $this->suppliers(5);
        $photo = $this->publicPhoto($a);
        $second = $this->publicPhoto($a);
        $fan = User::factory()->create(['created_at' => now()->subDays(30)]);
        // Same member, same Manila week (Monday 18 January 2027), two works: counts once.
        foreach ([$photo, $second] as $item) {
            DB::table('portfolio_appreciations')->insert(['user_id' => $fan->id, 'portfolio_item_id' => $item->id, 'created_at' => now()->subHour(), 'updated_at' => now()]);
        }
        // The same member the week before counts again (Sunday 17 January, 23:30 in Manila).
        DB::table('portfolio_appreciations')->insert(['user_id' => $fan->id, 'portfolio_item_id' => $this->publicPhoto($a)->id, 'created_at' => '2027-01-17 15:30:00', 'updated_at' => now()]);
        $this->appreciate($photo, 3, '1 day', ['created_at' => now()->subDays(3)]); // accounts too new
        $this->appreciate($photo, 3, '1 day', ['email_verified_at' => null]);
        $team = $this->memberOf($a);
        $team->forceFill(['created_at' => now()->subDays(30)])->save();
        DB::table('portfolio_appreciations')->insert(['user_id' => $team->id, 'portfolio_item_id' => $second->id, 'created_at' => now(), 'updated_at' => now()]);
        $this->appreciate($this->publicPhoto($b), 3);

        $counted = app(SupplierRankingService::class)->counted(now()->subDays(90))->countBy('supplier_id');
        $this->assertSame(2, $counted[$a->id]);
        $this->assertSame([$b->slug, $a->slug], $this->slugs('/rankings/top'));
    }

    public function test_one_account_counts_toward_its_first_20_suppliers_a_week(): void
    {
        $suppliers = $this->suppliers(22);
        $fan = User::factory()->create(['created_at' => now()->subDays(30)]);
        foreach ($suppliers as $i => $supplier) {
            DB::table('portfolio_appreciations')->insert(['user_id' => $fan->id, 'portfolio_item_id' => $this->publicPhoto($supplier)->id, 'created_at' => now()->subMinutes(60 - $i), 'updated_at' => now()]);
        }
        // The week before has its own 20.
        DB::table('portfolio_appreciations')->insert(['user_id' => $fan->id, 'portfolio_item_id' => $this->publicPhoto($suppliers[21])->id, 'created_at' => now()->subWeek(), 'updated_at' => now()]);

        $counted = app(SupplierRankingService::class)->counted(now()->subDays(90))->pluck('supplier_id')->sort()->values()->all();
        $this->assertSame([...array_map(fn ($s) => $s->id, array_slice($suppliers, 0, 20)), $suppliers[21]->id], $counted);
    }

    public function test_suspended_and_deleting_accounts_are_not_counted(): void
    {
        [$a] = $this->suppliers(5);
        $photo = $this->publicPhoto($a);
        $this->appreciate($photo, 2);
        $this->appreciate($photo, 3, '1 day', ['status' => UserStatus::Suspended]);
        $this->appreciate($photo, 3, '1 day', ['deletion_requested_at' => now()]);

        $counted = app(SupplierRankingService::class)->counted(now()->subDays(90))->countBy('supplier_id');
        $this->assertSame(2, $counted[$a->id]);
    }

    public function test_spike_is_flagged_once_for_review_and_nothing_is_removed(): void
    {
        [$a, $b] = $this->suppliers(5);
        $this->appreciate($this->publicPhoto($a), 15, '1 hour');
        $this->appreciate($this->publicPhoto($a), 4, '14 days'); // weekly average 1 over the previous 4 weeks
        $this->appreciate($this->publicPhoto($b), 14, '1 hour'); // below the minimum

        $this->artisan('rankings:flag-spikes')->assertSuccessful();
        $this->artisan('rankings:flag-spikes')->assertSuccessful();

        $flags = AuditLog::query()->where('action', 'ranking.spike_flagged')->get();
        $this->assertCount(1, $flags);
        $this->assertSame($a->id, (int) $flags[0]->auditable_id);
        $this->assertSame($a->slug, $this->slugs('/rankings/top')[0]);
    }

    public function test_a_deleted_business_does_not_stop_the_spike_check_for_others(): void
    {
        [$gone, $spiking] = $this->suppliers(2);
        $this->appreciate($this->publicPhoto($gone), 15, '1 hour');
        $this->appreciate($this->publicPhoto($spiking), 15, '1 hour');
        $gone->delete();

        $this->artisan('rankings:flag-spikes')->assertSuccessful();
        $this->assertSame([$spiking->id], AuditLog::query()->where('action', 'ranking.spike_flagged')->pluck('auditable_id')->map(fn ($id) => (int) $id)->all());
    }

    public function test_supplier_dashboard_lists_held_ranks_and_share_card_exists_only_while_held(): void
    {
        Storage::fake('local');
        [$a, $b] = $this->suppliers(5);
        $this->seed(RoleSeeder::class);
        $owner = $this->memberOf($a);
        $owner->assignRole('supplier');
        $other = $this->memberOf($b);
        $other->assignRole('supplier');
        $this->appreciate($this->publicPhoto($a), 2);

        $data = $this->actingAs($owner)->getJson("/api/v1/supplier/businesses/{$a->ulid}/rankings")->assertOk()->json('data');
        $this->assertSame(['top', 'most-engaged', 'top'], array_column($data['places'], 'list'));
        $this->assertSame('Most appreciated suppliers, last 90 days', $data['places'][0]['title']);
        $this->assertSame('/rankings/top?category=photography', $data['places'][2]['url']);
        $this->assertCount(4, $data['lists']);
        $this->assertSame(0, $data['open_inquiries']);
        $this->actingAs($other)->getJson("/api/v1/supplier/businesses/{$a->ulid}/rankings")->assertNotFound();

        $image = $this->get("/rankings/top/share/{$a->slug}/image.png")->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->assertSame([1200, 630], array_slice(getimagesizefromstring($image->getContent()), 0, 2));
        $square = $this->get("/rankings/top/share/{$a->slug}/image.png?category=photography&size=square")->assertOk();
        $this->assertSame([1080, 1080], array_slice(getimagesizefromstring($square->getContent()), 0, 2));
        $this->get("/rankings/top/share/{$a->slug}")->assertOk()
            ->assertSee('<meta property="og:image" content="'.rtrim((string) config('app.url'), '/')."/rankings/top/share/{$a->slug}/image.png\"", false)
            ->assertSee("{$a->name} is #1 in Most appreciated suppliers, last 90 days", false);

        $this->get("/rankings/rising/share/{$a->slug}/image.png")->assertNotFound();
        $this->get("/rankings/top/share/{$b->slug}/image.png")->assertNotFound();
        $this->get("/rankings/top/share/{$b->slug}")->assertNotFound();
        $a->forceFill(['status' => 'suspended'])->save();
        $this->get("/rankings/top/share/{$a->slug}/image.png")->assertNotFound();
    }

    public function test_contact_email_accounts_taken_back_appreciations_and_the_weekly_supplier_cap(): void
    {
        $suppliers = $this->suppliers(21);
        $suppliers[0]->forceFill(['public_email' => 'Owner@Example.test'])->save();
        $alias = User::factory()->create(['email' => 'owner@example.test', 'created_at' => now()->subDays(30)]);
        $photo = $this->publicPhoto($suppliers[0]);
        DB::table('portfolio_appreciations')->insert(['user_id' => $alias->id, 'portfolio_item_id' => $photo->id, 'created_at' => now()->subDay(), 'updated_at' => now()]);
        $gone = User::factory()->create(['created_at' => now()->subDays(30)]);
        $id = DB::table('portfolio_appreciations')->insertGetId(['user_id' => $gone->id, 'portfolio_item_id' => $photo->id, 'created_at' => now()->subDay(), 'updated_at' => now()]);
        DB::table('portfolio_appreciations')->where('id', $id)->delete(); // taken back

        // One busy account appreciates 21 suppliers in a week: only its first 20 count.
        $bot = User::factory()->create(['created_at' => now()->subDays(30)]);
        foreach ($suppliers as $i => $supplier) {
            DB::table('portfolio_appreciations')->insert(['user_id' => $bot->id, 'portfolio_item_id' => $this->publicPhoto($supplier)->id, 'created_at' => now()->subHours(30 - $i), 'updated_at' => now()]);
        }

        $counted = app(SupplierRankingService::class)->counted(now()->subDays(90));
        $this->assertSame(20, $counted->count());
        $this->assertSame(0, $counted->where('user_id', $alias->id)->count());
        $this->assertSame(0, $counted->where('supplier_id', $suppliers[20]->id)->count());
    }

    public function test_saves_follow_the_same_rules(): void
    {
        [$a, $b] = $this->suppliers(5);
        $member = $this->memberOf($a);
        $member->forceFill(['created_at' => now()->subDays(30)])->save();
        $fresh = User::factory()->create();
        $unverified = User::factory()->create(['created_at' => now()->subDays(30), 'email_verified_at' => null]);
        $fan = User::factory()->create(['created_at' => now()->subDays(30)]);
        foreach ([[$member, $a], [$fresh, $a], [$unverified, $a], [$fan, $b]] as [$user, $supplier]) {
            DB::table('favorites')->insert(['user_id' => $user->id, 'supplier_id' => $supplier->id, 'created_at' => now()->subDay(), 'updated_at' => now()]);
        }

        $this->assertSame([$b->slug], $this->slugs('/rankings/most-engaged'));
    }

    public function test_a_supplier_suspended_after_caching_drops_out_at_once_and_its_cards_are_purged(): void
    {
        Storage::fake('local');
        [$a, $b] = $this->suppliers(5);
        $this->appreciate($this->publicPhoto($a), 3);
        $this->appreciate($this->publicPhoto($b), 1);
        $this->assertSame([$a->slug, $b->slug], $this->slugs('/rankings/top'));
        $this->get("/rankings/top/share/{$a->slug}/image.png")->assertOk();
        $this->assertNotEmpty(Storage::disk('local')->allFiles("share-cards/rankings/{$a->ulid}"));

        $a->forceFill(['status' => 'suspended'])->save();

        $props = $this->page('/rankings/top');
        $this->assertSame([$b->slug], array_column($props['entries'], 'slug'));
        $this->assertSame(1, $props['entries'][0]['rank']);
        $this->get("/rankings/top/share/{$a->slug}/image.png")->assertNotFound();
        $this->assertSame([], Storage::disk('local')->allFiles("share-cards/rankings/{$a->ulid}"));
    }

    public function test_asking_for_a_rank_a_supplier_does_not_hold_keeps_its_other_cards(): void
    {
        Storage::fake('local');
        [$a] = $this->suppliers(5);
        $this->appreciate($this->publicPhoto($a), 3);
        $this->get("/rankings/top/share/{$a->slug}/image.png")->assertOk();

        $this->get("/rankings/rising/share/{$a->slug}/image.png")->assertNotFound();
        $this->assertNotEmpty(Storage::disk('local')->allFiles("share-cards/rankings/{$a->ulid}"));
    }

    public function test_admin_leaves_a_business_out_with_a_reason_and_restores_it(): void
    {
        $this->seed(RoleSeeder::class);
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        [$a, $b] = $this->suppliers(6);
        $this->appreciate($this->publicPhoto($a), 3);
        $this->appreciate($this->publicPhoto($b), 1);
        $this->assertSame($a->slug, $this->slugs('/rankings/top')[0]);

        $this->actingAs(User::factory()->create())->postJson('/api/v1/admin/rankings/exclusions', ['slug' => $a->slug, 'reason' => 'Confirmed fake accounts'])->assertForbidden();
        $this->actingAs($admin)->postJson('/api/v1/admin/rankings/exclusions', ['slug' => $a->slug])->assertUnprocessable();
        $this->actingAs($admin)->postJson('/api/v1/admin/rankings/exclusions', ['slug' => $a->slug, 'reason' => 'Confirmed fake accounts'])
            ->assertOk()->assertJsonPath('data.excluded.0.slug', $a->slug)->assertJsonPath('data.excluded.0.reason', 'Confirmed fake accounts');
        $this->assertSame(1, AuditLog::where('action', 'ranking.supplier_excluded')->count());
        $this->assertSame([$b->slug], $this->slugs('/rankings/top'));
        $this->assertSame(5, $this->page('/rankings/top')['eligible']);

        $this->actingAs($admin)->deleteJson("/api/v1/admin/rankings/exclusions/{$a->ulid}", ['reason' => 'Reviewed again, real'])->assertOk()->assertJsonCount(0, 'data.excluded');
        $this->assertSame(1, AuditLog::where('action', 'ranking.supplier_restored')->count());
        $this->assertSame($a->slug, $this->slugs('/rankings/top')[0]);

        $this->appreciate($this->publicPhoto($a), 15, '1 hour');
        $this->artisan('rankings:flag-spikes')->assertSuccessful();
        $this->actingAs($admin)->getJson('/api/v1/admin/rankings')->assertOk()->assertJsonPath('data.flags.0.supplier.slug', $a->slug);
    }

    public function test_ranking_code_never_reads_plans_placements_badges_levels_or_points(): void
    {
        foreach (['app/Services/Rankings/SupplierRankingService.php', 'app/Http/Controllers/RankingController.php'] as $file) {
            $source = (string) file_get_contents(base_path($file));
            $this->assertDoesNotMatchRegularExpression('/FeaturedPlacement|featured_placements|Subscription|subscriptions|SupplierRecognition|revoked_badges|completeness|points|level\(/i', $source, $file);
        }
    }
}
