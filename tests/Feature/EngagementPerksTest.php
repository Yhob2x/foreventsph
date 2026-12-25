<?php

namespace Tests\Feature;

use App\Http\Controllers\RankingController;
use App\Models\MonthlyRanking;
use App\Models\PortfolioItem;
use App\Models\PromoTemplate;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Rankings\MonthlyRankingService;
use App\Services\Rankings\SupplierRankingService;
use App\Support\LocalDate;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Recognition tab perks (owner request 2026-12-24): share visits, shared-page strip, website badge, recap kit, ranked Promo access. */
class EngagementPerksTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2027-01-20 04:00:00', 'UTC'));
        Storage::fake('local');
        Storage::fake('public');
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
    }

    private function appreciate(PortfolioItem $item, int $count): void
    {
        foreach (User::factory()->count($count)->create(['created_at' => now()->subDays(30)]) as $user) {
            DB::table('portfolio_appreciations')->insert(['user_id' => $user->id, 'portfolio_item_id' => $item->id, 'created_at' => now()->subDay(), 'updated_at' => now()->subDay()]);
        }
    }

    /** Five public suppliers; the first holds #1 in Most appreciated. @return list<Supplier> */
    private function ranked(): array
    {
        $suppliers = array_map(fn () => $this->publicSupplier(), range(1, 5));
        $this->appreciate($this->publicPhoto($suppliers[0]), 3);
        $this->appreciate($this->publicPhoto($suppliers[1]), 1);

        return $suppliers;
    }

    private function owner(Supplier $supplier): User
    {
        $user = $this->memberOf($supplier);
        $user->assignRole('supplier');

        return $user;
    }

    private function share(Supplier $supplier, string $ref = 'share-rank', string $agent = 'Mozilla/5.0 Browser A', string $ip = '203.0.113.5')
    {
        return $this->withServerVariables(['REMOTE_ADDR' => $ip])->withHeader('User-Agent', $agent)
            ->postJson("/api/v1/suppliers/{$supplier->slug}/share-visits", ['ref' => $ref]);
    }

    private function shareVisits(Supplier $supplier): int
    {
        return (int) DB::table('supplier_daily_stats')->where('supplier_id', $supplier->id)->where('stat_date', LocalDate::today())->value('share_visits');
    }

    public function test_share_visits_count_once_per_visitor_per_day_and_skip_members_admins_and_bots(): void
    {
        $supplier = $this->publicSupplier();
        $this->share($supplier)->assertNoContent();
        $this->share($supplier, 'share-badge')->assertNoContent(); // same visitor, same day: once
        $this->share($supplier, 'share-profile', 'Mozilla/5.0 Browser B')->assertNoContent(); // same IP, new agent: still once
        $this->share($supplier, 'share-profile', ip: '198.51.100.7')->assertNoContent();
        $this->share($supplier, 'share-rank', 'Googlebot/2.1')->assertNoContent();
        $this->share($supplier, 'share-anything')->assertUnprocessable();
        $this->assertSame(2, $this->shareVisits($supplier));
        // A profile view by the same visitor is counted on its own.
        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.5'])->withHeader('User-Agent', 'Mozilla/5.0 Browser A')->postJson("/api/v1/suppliers/{$supplier->slug}/views")->assertNoContent();
        $this->assertSame(1, (int) DB::table('supplier_daily_stats')->where('supplier_id', $supplier->id)->value('profile_views'));

        $this->actingAs($this->memberOf($supplier));
        $this->share($supplier, 'share-rank', 'Mozilla/5.0 Browser C')->assertNoContent();
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        // The sanctum guard keeps the member resolved by the request before; start the admin on fresh guards.
        $this->app['auth']->forgetGuards();
        $this->actingAs($admin);
        $this->share($supplier, 'share-rank', 'Mozilla/5.0 Browser D')->assertNoContent();
        $this->assertSame(2, $this->shareVisits($supplier));

        // Admin KPI total for the period; never on the public supplier answer.
        $this->getJson('/api/v1/admin/kpis')->assertOk()->assertJsonPath('data.discovery.share_visits', 2);
        $this->assertArrayNotHasKey('share_visits', $this->getJson("/api/v1/suppliers/{$supplier->slug}")->json('data'));

        $draft = $this->publicSupplier(false);
        $this->share($draft)->assertNotFound();
    }

    public function test_supplier_rankings_carry_dated_period_share_ref_badge_and_own_share_visits(): void
    {
        [$a] = $this->ranked();
        DB::table('supplier_daily_stats')->insert([
            ['supplier_id' => $a->id, 'stat_date' => LocalDate::now()->subDays(3)->toDateString(), 'share_visits' => 4, 'created_at' => now(), 'updated_at' => now()],
            ['supplier_id' => $a->id, 'stat_date' => LocalDate::now()->subDays(40)->toDateString(), 'share_visits' => 9, 'created_at' => now(), 'updated_at' => now()],
        ]);

        $data = $this->actingAs($this->owner($a))->getJson("/api/v1/supplier/businesses/{$a->ulid}/rankings")->assertOk()->json('data');
        $this->assertSame(4, $data['share_visits_30d']);
        $place = $data['places'][0];
        $this->assertSame('Last 90 days, as of 20 Jan 2027', $place['period']);
        $this->assertStringEndsWith("/rankings/top/share/{$a->slug}?ref=share-rank", $place['share_url']);
        $this->assertStringEndsWith("/rankings/top/share/{$a->slug}?ref=share-badge", $place['badge']['link_url']);
        $this->assertStringEndsWith('/rankings/badge/'.RankingController::badgeToken('top', $a->slug, null, null).'.svg', $place['badge']['image_url']);
    }

    public function test_website_badge_is_a_dated_cacheable_svg_while_held_and_404_after(): void
    {
        [$a, $b] = $this->ranked();
        $token = RankingController::badgeToken('top', $a->slug, 'photography', null);
        $response = $this->get("/rankings/badge/{$token}.svg")->assertOk()->assertHeader('Content-Type', 'image/svg+xml; charset=UTF-8');
        $this->assertStringContainsString('#1 Most appreciated photography suppliers', $response->getContent());
        $this->assertStringContainsString('Jan 2027', $response->getContent());
        $this->assertStringContainsString('max-age=3600', (string) $response->headers->get('Cache-Control'));
        $this->assertEmpty($response->headers->getCookies());

        $this->get('/rankings/badge/'.RankingController::badgeToken('rising', $a->slug, null, null).'.svg')->assertNotFound();
        $this->get('/rankings/badge/'.RankingController::badgeToken('top', 'no-such-supplier', null, null).'.svg')->assertNotFound();
        $this->get('/rankings/badge/'.RankingController::badgeToken('best', $a->slug, null, null).'.svg')->assertNotFound();
        $this->get('/rankings/badge/not-a-real-token.svg')->assertNotFound();

        $a->forceFill(['status' => 'suspended'])->save();
        $this->get("/rankings/badge/{$token}.svg")->assertNotFound();
        $this->assertNotNull($b->fresh());
    }

    public function test_shared_rank_link_lands_on_the_supplier_with_more_from_the_same_list(): void
    {
        [$a, $b] = $this->ranked();
        // A plain share link still goes to the list.
        $this->get("/rankings/top/share/{$a->slug}")->assertOk()
            ->assertSee('<script src="/share-redirect.js" defer></script>', false)->assertDontSee('<script>', false)
            ->assertSee('<a href="'.url('/rankings/top').'">', false);
        $this->get("/rankings/top/share/{$a->slug}?category=photography&ref=share-rank")->assertOk()
            ->assertSee('<a href="'.e(url("/suppliers/{$a->slug}").'?ref=share-rank&list=top&category=photography').'">', false)
            ->assertSee('<meta property="og:url" content="'.e(url("/rankings/top/share/{$a->slug}").'?category=photography&ref=share-rank').'">', false);

        $this->get("/suppliers/{$a->slug}?ref=share-rank&list=top&category=photography")->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->where('more.heading', 'More top photography suppliers')
                ->where('more.entries.0.slug', $b->slug)->has('more.entries', 1)->where('more.list_url', '/rankings/top?category=photography')
                ->where('more.browse_url', '/?view=suppliers&category=photography'));
        // Without a share ref, or when nobody else is ranked, there is no strip.
        $this->get("/suppliers/{$a->slug}")->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->where('more', null));
        $this->get("/suppliers/{$b->slug}?ref=share-profile")->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->where('more.entries.0.slug', $a->slug));
        $this->get("/share/suppliers/{$a->slug}?ref=share-profile")->assertOk()->assertSee('<a href="'.e(url("/suppliers/{$a->slug}").'?ref=share-profile').'">', false);
    }

    public function test_premium_templates_open_while_a_top_three_of_twenty_is_held_and_close_after(): void
    {
        $suppliers = array_map(fn () => $this->publicSupplier(), range(1, 19));
        foreach ([5, 4, 3, 2] as $i => $count) {
            $this->appreciate($this->publicPhoto($suppliers[$i]), $count);
        }
        [$a, , $third, $fourth] = $suppliers;
        $template = new PromoTemplate;
        $template->forceFill([
            'name' => 'Pro design', 'description' => 'A test design.', 'tier' => 'premium', 'purpose' => 'introduction', 'composition' => 'intro_card',
            'look' => ['paper' => '#FFFFFF', 'ink' => '#20231D', 'muted' => '#5B6057', 'accent' => '#0057FF', 'soft' => '#E8EEFF', 'font' => 'DMSerifDisplay-Regular'],
            'copy' => ['headline' => 'Hello from {name}'], 'ratios' => ['landscape'], 'formats' => ['png'], 'status' => 'published',
        ])->save();
        $save = fn (Supplier $supplier) => $this->postJson("/api/v1/supplier/businesses/{$supplier->ulid}/promo/designs",
            ['ratio' => 'landscape', 'content' => ['headline' => 'Garden weddings'], 'template' => $template->ulid]);

        // First of 19: the list is too short for the perk, and the rank itself stays.
        $this->actingAs($this->owner($a));
        $this->assertSame(1, app(SupplierRankingService::class)->rankOf($a, 'top'));
        $this->getJson("/api/v1/supplier/businesses/{$a->ulid}/promo")->assertOk()
            ->assertJsonPath('data.access.premium', false)->assertJsonPath('data.access.unlocked_by_ranking', false);

        $unranked = $this->publicSupplier(); // the 20th
        SupplierRankingService::forgetCached();
        $this->assertTrue(app(SupplierRankingService::class)->holdsTop($third, 3, 20));
        $this->assertFalse(app(SupplierRankingService::class)->holdsTop($fourth, 3, 20));
        $this->getJson("/api/v1/supplier/businesses/{$a->ulid}/promo")->assertOk()
            ->assertJsonPath('data.access.premium', true)->assertJsonPath('data.access.unlocked_by_ranking', true);
        $id = $save($a)->assertCreated()->json('data.id');

        $this->actingAs($this->owner($fourth));
        $save($fourth)->assertForbidden()->assertJsonPath('error.code', 'PREMIUM_REQUIRED');
        $this->actingAs($this->owner($unranked));
        $this->getJson("/api/v1/supplier/businesses/{$unranked->ulid}/promo")->assertOk()
            ->assertJsonPath('data.access.premium', false)->assertJsonPath('data.access.unlocked_by_ranking', false);
        $save($unranked)->assertForbidden()->assertJsonPath('error.code', 'PREMIUM_REQUIRED');

        // The rank is lost: no new premium use; the design made meanwhile is kept.
        DB::table('portfolio_appreciations')->delete();
        SupplierRankingService::forgetCached();
        $this->actingAs($a->members()->first());
        $this->getJson("/api/v1/supplier/businesses/{$a->ulid}/promo")->assertOk()->assertJsonPath('data.access.premium', false);
        $save($a)->assertForbidden();
        $this->getJson("/api/v1/supplier/businesses/{$a->ulid}/promo/designs/{$id}")->assertOk()->assertJsonPath('data.locked', true);
        // Rankings did not move for it: the list is computed from activity only.
        $this->assertSame([], app(SupplierRankingService::class)->list('top')['entries']);
    }

    public function test_monthly_recap_kit_is_admin_only_with_real_names_and_links(): void
    {
        [$a, $b] = $this->ranked();
        $photo = $this->publicPhoto($b);
        DB::table('portfolio_appreciations')->insert(['user_id' => User::factory()->create(['created_at' => '2026-10-01 00:00:00'])->id, 'portfolio_item_id' => $photo->id,
            'created_at' => Carbon::parse('2026-12-10 04:00:00'), 'updated_at' => Carbon::parse('2026-12-10 04:00:00')]);
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        app(MonthlyRankingService::class)->publish('2026-12', $admin);
        $this->assertNotNull(MonthlyRanking::query()->where('month', '2026-12')->value('published_at'));

        $this->getJson('/api/v1/admin/monthly-rankings/2026-12/recap')->assertUnauthorized();
        $this->actingAs($this->owner($a))->getJson('/api/v1/admin/monthly-rankings/2026-12/recap')->assertForbidden();

        $data = $this->actingAs($admin)->getJson('/api/v1/admin/monthly-rankings/2026-12/recap')->assertOk()->json('data');
        $root = rtrim((string) config('app.url'), '/');
        $this->assertSame("{$root}/best-of/2026-12?ref=share-bestof", $data['best_of']['share_url']);
        $this->assertSame($b->name, $data['best_of']['entries'][0]['name']);
        $this->assertSame($a->name, $data['leaders'][0]['name']);
        $this->assertSame("{$root}/rankings/top/share/{$a->slug}?ref=share-rank", $data['leaders'][0]['share_url']);
        $this->assertStringContainsString("#1 {$b->name}: {$root}/suppliers/{$b->slug}", $data['caption']);
        $this->assertStringContainsString("Most appreciated suppliers, last 90 days: {$a->name} (Last 90 days, as of 20 Jan 2027)", $data['caption']);
        $this->assertStringContainsString('never paid for', $data['caption']);

        // An unpublished month has no Best of the month part.
        $this->getJson('/api/v1/admin/monthly-rankings/2026-11/recap')->assertOk()->assertJsonPath('data.best_of', null);
    }
}
