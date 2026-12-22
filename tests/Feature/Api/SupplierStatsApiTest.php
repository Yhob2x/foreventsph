<?php

namespace Tests\Feature\Api;

use App\Enums\InquiryOutcome;
use App\Enums\InquiryStatus;
use App\Models\ConsentText;
use App\Models\Supplier;
use App\Models\SupplierDailyStat;
use App\Models\SupplierInquiry;
use App\Models\SupplierProfileView;
use App\Models\User;
use App\Support\LocalDate;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** WP-2.8: profile views and Messenger opens are recorded and de-duplicated; the dashboard reads them. */
class SupplierStatsApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
    }

    private function hit(Supplier $supplier, string $kind = 'views', string $ip = '203.0.113.5', string $agent = 'Mozilla/5.0 Browser A')
    {
        return $this->withServerVariables(['REMOTE_ADDR' => $ip])->withHeader('User-Agent', $agent)
            ->postJson("/api/v1/suppliers/{$supplier->slug}/{$kind}");
    }

    private function today(Supplier $supplier, string $column): int
    {
        return (int) DB::table('supplier_daily_stats')->where('supplier_id', $supplier->id)
            ->where('stat_date', LocalDate::today())->value($column);
    }

    private function owner(Supplier $supplier): User
    {
        $user = $this->memberOf($supplier);
        $user->assignRole('supplier');

        return $user;
    }

    private function inquiry(Supplier $supplier, InquiryStatus $status, array $attributes = []): void
    {
        $consent = ConsentText::firstOrCreate(['consent_key' => 'direct_inquiry', 'version' => '1.0'], [
            'body' => 'I agree.', 'body_sha256' => hash('sha256', 'I agree.'), 'effective_at' => now(),
        ]);
        (new SupplierInquiry)->forceFill(array_merge([
            'supplier_id' => $supplier->id, 'contact_name' => 'Test Customer', 'contact_email' => 'customer@example.test',
            'message' => 'Hello', 'status' => $status, 'consent_text_id' => $consent->id, 'consent_given_at' => now(),
            'ip_hash' => str_repeat('a', 64),
        ], $attributes))->save();
    }

    public function test_profile_view_counts_once_per_visitor_per_day(): void
    {
        $supplier = $this->publicSupplier();

        $this->hit($supplier)->assertNoContent();
        $this->hit($supplier)->assertNoContent();
        $this->hit($supplier, agent: 'Mozilla/5.0 Browser B')->assertNoContent();
        $this->assertSame(2, $this->today($supplier, 'profile_views'));

        $this->travel(1)->day();
        $this->hit($supplier)->assertNoContent();
        $this->assertSame(1, $this->today($supplier, 'profile_views'));
        $this->assertSame(3, (int) DB::table('supplier_daily_stats')->where('supplier_id', $supplier->id)->sum('profile_views'));
    }

    public function test_view_and_contact_are_deduplicated_separately(): void
    {
        $supplier = $this->publicSupplier();

        $this->hit($supplier)->assertNoContent();
        $this->hit($supplier, 'contact-clicks')->assertNoContent();
        $this->hit($supplier, 'contact-clicks')->assertNoContent();

        $this->assertSame(1, $this->today($supplier, 'profile_views'));
        $this->assertSame(1, $this->today($supplier, 'contact_clicks'));
        $this->assertSame(0, $this->today($supplier, 'photo_views'));
    }

    public function test_no_ip_or_user_agent_is_stored(): void
    {
        $supplier = $this->publicSupplier();
        $this->hit($supplier)->assertNoContent();

        $row = (array) DB::table('supplier_profile_views')->first();
        $this->assertMatchesRegularExpression('/^[0-9a-f]{64}$/', $row['visitor_hash']);
        $this->assertStringNotContainsString('203.0.113.5', json_encode($row));
        $this->assertStringNotContainsString('Browser A', json_encode($row));
    }

    public function test_members_and_admins_are_not_counted(): void
    {
        $supplier = $this->publicSupplier();
        $this->actingAs($this->memberOf($supplier));
        $this->hit($supplier)->assertNoContent();
        $this->hit($supplier, 'contact-clicks')->assertNoContent();

        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $this->actingAs($admin);
        $this->hit($supplier)->assertNoContent();

        $this->assertSame(0, DB::table('supplier_profile_views')->count());
        $this->assertSame(0, DB::table('supplier_daily_stats')->count());
    }

    public function test_bots_are_not_counted(): void
    {
        $supplier = $this->publicSupplier();

        $this->hit($supplier, agent: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)')->assertNoContent();
        $this->hit($supplier, agent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')->assertNoContent();
        $this->hit($supplier, 'contact-clicks', agent: 'curl/8.4.0')->assertNoContent();

        $this->assertSame(0, DB::table('supplier_daily_stats')->count());
    }

    public function test_share_preview_crawler_hits_are_not_counted(): void
    {
        $supplier = $this->publicSupplier();

        $this->withHeader('User-Agent', 'Mozilla/5.0 Browser A')->get("/share/suppliers/{$supplier->slug}")->assertOk();

        $this->assertSame(0, DB::table('supplier_daily_stats')->count());
    }

    public function test_ineligible_supplier_returns_404(): void
    {
        $draft = $this->publicSupplier(published: false);

        $this->hit($draft)->assertNotFound();
        $this->hit($draft, 'contact-clicks')->assertNotFound();
        $this->assertSame(0, DB::table('supplier_profile_views')->count());
    }

    public function test_photo_view_increments_supplier_photo_views(): void
    {
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);

        foreach ([1, 2] as $_) {
            $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.5'])->withHeader('User-Agent', 'Browser A')
                ->postJson("/api/v1/portfolio/{$photo->ulid}/views")->assertNoContent();
        }

        $this->assertSame(1, $this->today($supplier, 'photo_views'));
    }

    public function test_stats_require_sign_in_and_membership(): void
    {
        $supplier = $this->publicSupplier();
        $url = "/api/v1/supplier/businesses/{$supplier->ulid}/stats";

        $this->getJson($url)->assertUnauthorized();

        $stranger = User::factory()->create();
        $stranger->assignRole('supplier');
        $this->actingAs($stranger)->getJson($url)->assertNotFound();
    }

    public function test_stats_return_current_and_previous_period(): void
    {
        $supplier = $this->publicSupplier();
        $other = $this->publicSupplier();
        $row = fn (Supplier $s, int $daysAgo, array $counts) => DB::table('supplier_daily_stats')->insert(array_merge([
            'supplier_id' => $s->id, 'stat_date' => LocalDate::now()->subDays($daysAgo)->toDateString(), 'created_at' => now(), 'updated_at' => now(),
        ], $counts));
        $row($supplier, 0, ['profile_views' => 3, 'photo_views' => 5, 'contact_clicks' => 1]);
        $row($supplier, 29, ['profile_views' => 2]);
        $row($supplier, 30, ['profile_views' => 4, 'contact_clicks' => 2]);
        $row($supplier, 59, ['photo_views' => 1]);
        $row($supplier, 60, ['profile_views' => 100]);
        $row($other, 0, ['profile_views' => 50]);

        $this->publicPhoto($supplier, ['appreciations_count' => 3]);
        $this->publicPhoto($supplier, ['appreciations_count' => 4]);
        $supplier->favoritedBy()->attach(User::factory()->count(2)->create()->pluck('id'));

        $this->inquiry($supplier, InquiryStatus::New);
        $this->inquiry($supplier, InquiryStatus::Responded);
        $this->inquiry($supplier, InquiryStatus::Responded, ['is_spam_flagged' => true]);
        $this->inquiry($supplier, InquiryStatus::Closed, ['outcome' => InquiryOutcome::Spam->value]);
        $this->inquiry($supplier, InquiryStatus::Closed, ['created_at' => now()->subDays(40)]);

        $response = $this->actingAs($this->owner($supplier))
            ->getJson("/api/v1/supplier/businesses/{$supplier->ulid}/stats?days=30")->assertOk();
        $noLeads = ['received' => 0, 'viewed' => 0, 'declined' => 0, 'proposals_sent' => 0, 'proposals_accepted' => 0, 'contact_shares' => 0];

        $response->assertExactJson(['data' => [
            'days' => 30,
            'current' => ['profile_views' => 5, 'photo_views' => 5, 'contact_clicks' => 1,
                'inquiries' => ['total' => 2, 'new' => 1, 'viewed' => 0, 'responded' => 1, 'closed' => 0],
                'leads' => $noLeads],
            'previous' => ['profile_views' => 4, 'photo_views' => 1, 'contact_clicks' => 2,
                'inquiries' => ['total' => 1, 'new' => 0, 'viewed' => 0, 'responded' => 0, 'closed' => 1],
                'leads' => $noLeads],
            'saves' => 2,
            'appreciations' => 7,
            'response_rate' => null,
        ]]);
    }

    public function test_free_plan_only_allows_30_days(): void
    {
        $supplier = $this->publicSupplier();
        $owner = $this->owner($supplier);
        $url = "/api/v1/supplier/businesses/{$supplier->ulid}/stats";

        $this->actingAs($owner)->getJson($url)->assertOk()->assertJsonPath('data.days', 30);
        $this->actingAs($owner)->getJson($url.'?days=90')->assertUnprocessable()
            ->assertJsonPath('error.details.days.0', 'Your plan shows the last 30 days.');
        $this->actingAs($owner)->getJson($url.'?days=abc')->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['days']]]);
    }

    public function test_old_rows_are_pruned(): void
    {
        $supplier = $this->publicSupplier();
        $this->hit($supplier)->assertNoContent();
        DB::table('supplier_profile_views')->insert([
            'supplier_id' => $supplier->id, 'kind' => 'view', 'visitor_hash' => str_repeat('b', 64),
            'viewed_on' => now()->subDays(3)->toDateString(), 'created_at' => now()->subDays(3),
        ]);
        DB::table('supplier_daily_stats')->insert([
            'supplier_id' => $supplier->id, 'stat_date' => now()->subMonths(13)->subDay()->toDateString(),
            'profile_views' => 9, 'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('supplier_daily_stats')->insert([
            'supplier_id' => $supplier->id, 'stat_date' => now()->subMonths(12)->toDateString(),
            'profile_views' => 4, 'created_at' => now(), 'updated_at' => now(),
        ]);

        Artisan::call('model:prune', ['--model' => [SupplierProfileView::class, SupplierDailyStat::class]]);

        $this->assertSame(1, DB::table('supplier_profile_views')->count());
        $this->assertSame(2, DB::table('supplier_daily_stats')->count());
    }

    public function test_prune_discovers_the_new_models(): void
    {
        Artisan::call('model:prune', ['--pretend' => true]);
        $output = Artisan::output();

        $this->assertStringContainsString(SupplierProfileView::class, $output);
        $this->assertStringContainsString(SupplierDailyStat::class, $output);
    }
}
