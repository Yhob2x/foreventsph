<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierMemberRole;
use App\Enums\VerificationStatus;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierPointEvent;
use App\Models\SupplierService;
use App\Models\User;
use App\Services\Suppliers\SupplierPoints;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Private points and weekly streaks (owner decision 2026-12-24): real actions only, idempotent, capped, members only. */
class SupplierPointsApiTest extends TestCase
{
    use PublicPortfolioFixtures;
    use RefreshDatabase;

    private User $owner;

    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        // Wednesday 2026-12-23 10:00 Manila.
        Carbon::setTestNow(Carbon::parse('2026-12-23 10:00', 'Asia/Manila'));
        $this->owner = User::factory()->create();
        $this->owner->assignRole('supplier');
        $this->supplier = Supplier::factory()->create();
        $this->supplier->forceFill(['completeness_score' => 50, 'verification_status' => VerificationStatus::NotSubmitted])->saveQuietly();
        $this->supplier->members()->attach($this->owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function url(): string
    {
        return '/api/v1/supplier/businesses/'.$this->supplier->ulid.'/points';
    }

    private function work(string $at, string $visibility = 'visible'): PortfolioItem
    {
        return PortfolioItem::forceCreate([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'item_type' => 'video_link',
            'external_video_url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'visibility' => $visibility,
            'moderation_status' => 'approved', 'rights_attested_at' => now(),
            'created_at' => Carbon::parse($at, 'Asia/Manila')->utc(), 'updated_at' => Carbon::parse($at, 'Asia/Manila')->utc(),
        ]);
    }

    private function inquiry(string $created, ?string $responded, bool $spam = false): void
    {
        // Fixture rows only: parents not needed, and the test transaction is rolled back before the check.
        DB::statement('PRAGMA defer_foreign_keys = ON');
        DB::table('supplier_inquiries')->insert([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'contact_name' => 'Test', 'message' => 'Hello',
            'consent_text_id' => 1, 'consent_given_at' => now(), 'is_spam_flagged' => $spam,
            'created_at' => Carbon::parse($created, 'Asia/Manila')->utc(), 'updated_at' => now(),
            'responded_at' => $responded ? Carbon::parse($responded, 'Asia/Manila')->utc() : null,
        ]);
    }

    private function award(): void
    {
        app(SupplierPoints::class)->award($this->supplier->fresh());
    }

    /** @return array<string, int> kind => total points */
    private function byKind(): array
    {
        return SupplierPointEvent::where('supplier_id', $this->supplier->id)->get()
            ->groupBy('kind')->map(fn ($rows) => (int) $rows->sum('points'))->all();
    }

    public function test_each_kind_is_awarded_from_real_records(): void
    {
        $this->work('2026-12-22 09:00');
        $this->work('2026-12-22 09:00', 'hidden');
        $this->supplier->forceFill(['completeness_score' => 100, 'verification_status' => VerificationStatus::Verified, 'verified_at' => now()])->saveQuietly();
        $this->inquiry('2026-12-21 09:00', '2026-12-21 20:00');
        $this->inquiry('2026-12-21 09:00', '2026-12-23 08:00');
        $this->inquiry('2026-12-21 09:00', null);
        $this->inquiry('2026-12-21 09:00', '2026-12-21 10:00', spam: true);
        // Fixture rows only: parents not needed, and the test transaction is rolled back before the check.
        DB::statement('PRAGMA defer_foreign_keys = ON');
        DB::table('supplier_proposals')->insert(['ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'lead_distribution_id' => 1,
            'event_request_id' => 1, 'title' => 'Quote', 'valid_until' => '2027-01-31', 'status' => 'sent', 'sent_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        DB::table('supplier_proposals')->insert(['ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'lead_distribution_id' => 1,
            'event_request_id' => 1, 'title' => 'Draft', 'valid_until' => '2027-01-31', 'status' => 'draft', 'created_at' => now(), 'updated_at' => now()]);
        $this->seed(SupplierCategorySeeder::class);
        SupplierService::forceCreate(['ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id,
            'supplier_category_id' => SupplierCategory::value('id'), 'name' => 'Coverage']);

        $this->award();

        $this->assertEquals([
            'work_published' => 5, 'profile_complete' => 20, 'verified' => 30, 'inquiry_answered_fast' => 10,
            'inquiry_answered' => 5, 'proposal_sent' => 5, 'offer_updated' => 2,
        ], $this->byKind());
    }

    public function test_awarding_again_changes_nothing_and_removed_content_keeps_its_points(): void
    {
        $item = $this->work('2026-12-22 09:00');
        $this->supplier->forceFill(['completeness_score' => 100])->saveQuietly();
        $this->award();
        Carbon::setTestNow(now()->addWeek());
        $this->award();
        $this->assertSame(2, SupplierPointEvent::count());

        $item->delete();
        $this->award();
        $this->assertSame(25, (int) SupplierPointEvent::sum('points'));
    }

    public function test_weekly_caps_stop_spam_uploads_and_offer_edits(): void
    {
        for ($i = 0; $i < 6; $i++) {
            $this->work('2026-12-22 09:0'.$i);
        }
        $this->work('2026-12-15 09:00');
        $this->seed(SupplierCategorySeeder::class);
        $category = SupplierCategory::value('id');
        foreach (['A', 'B', 'C'] as $name) {
            SupplierService::forceCreate(['ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'supplier_category_id' => $category, 'name' => $name]);
        }

        $this->award();

        // 4 works this week (cap 20) plus 1 last week; 2 + 2 + 1 for offers (cap 5).
        $this->assertSame(25, $this->byKind()['work_published']);
        $this->assertSame(5, $this->byKind()['offer_updated']);

        // An offer edited in a later week earns again, once.
        Carbon::setTestNow(now()->addWeek());
        SupplierService::first()->touch();
        $this->award();
        $this->award();
        $this->assertSame(7, $this->byKind()['offer_updated']);
    }

    public function test_streak_counts_manila_weeks_and_resets_quietly_after_a_missed_week(): void
    {
        // Sunday 23:30 Manila is still the week of Monday 2026-12-14 (Sunday 15:30 UTC).
        $this->work('2026-12-20 23:30');
        $this->work('2026-12-08 09:00');
        $this->work('2026-12-01 09:00');

        $this->award();
        $this->assertSame(['2026-11-30', '2026-12-07', '2026-12-14'], SupplierPointEvent::orderBy('week_start')->get()->map(fn ($e) => $e->week_start->toDateString())->all());

        // Nothing yet this week: last week's run still counts. Week of 2026-11-30, 12-07, 12-14 are consecutive.
        $this->actingAs($this->owner)->getJson($this->url())->assertOk()
            ->assertJsonPath('data.current_streak', 3)->assertJsonPath('data.best_streak', 3)
            ->assertJsonPath('data.this_week', 0)->assertJsonPath('data.total', 15);

        // A whole week with nothing: current resets, best stays.
        Carbon::setTestNow(Carbon::parse('2027-01-06 10:00', 'Asia/Manila'));
        $this->actingAs($this->owner)->getJson($this->url())->assertOk()
            ->assertJsonPath('data.current_streak', 0)->assertJsonPath('data.best_streak', 3);

        $this->work('2027-01-06 09:00');
        $this->actingAs($this->owner)->getJson($this->url())->assertOk()
            ->assertJsonPath('data.current_streak', 1)->assertJsonPath('data.this_week', 5)
            ->assertJsonPath('data.recent.0', ['kind' => 'work_published', 'description' => 'Published new work', 'points' => 5,
                'occurred_at' => Carbon::parse('2027-01-06 09:00', 'Asia/Manila')->utc()->toIso8601String()]);
    }

    public function test_only_members_see_points_and_they_are_never_public(): void
    {
        $this->work('2026-12-22 09:00');
        $stranger = User::factory()->create();
        $stranger->assignRole('supplier');
        $this->actingAs($stranger)->getJson($this->url())->assertNotFound();
        $this->assertSame(0, SupplierPointEvent::count());

        $public = $this->publicSupplier();
        $public->members()->attach($this->owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $this->supplier = $public;
        $this->work('2026-12-22 09:00');
        $this->actingAs($this->owner)->getJson($this->url())->assertOk()->assertJsonPath('data.total', 5);
        $payload = $this->getJson('/api/v1/suppliers/'.$public->slug)->assertOk()->getContent();
        $this->assertStringNotContainsString('points', $payload);
        $this->assertStringNotContainsString('streak', $payload);
    }

    public function test_the_nightly_command_awards_every_supplier(): void
    {
        $this->work('2026-12-22 09:00');
        $this->artisan('suppliers:award-points')->assertSuccessful();
        $this->artisan('suppliers:award-points')->assertSuccessful();
        $this->assertSame(5, (int) SupplierPointEvent::sum('points'));
    }
}
