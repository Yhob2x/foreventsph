<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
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

    private function work(string $at, string $visibility = 'visible', ?string $url = null): PortfolioItem
    {
        return PortfolioItem::forceCreate([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'item_type' => 'video_link',
            'external_video_url' => $url ?? 'https://www.youtube.com/watch?v='.Str::random(11), 'visibility' => $visibility,
            'moderation_status' => 'approved', 'rights_attested_at' => now(),
            'created_at' => Carbon::parse($at, 'Asia/Manila')->utc(), 'updated_at' => Carbon::parse($at, 'Asia/Manila')->utc(),
        ]);
    }

    private function withoutParentRows(): void
    {
        DB::statement(DB::getDriverName() === 'sqlite' ? 'PRAGMA defer_foreign_keys = ON' : 'SET SESSION foreign_key_checks = 0');
    }

    /** @param  array<string, mixed>  $extra */
    private function inquiry(string $created, ?string $responded, bool $spam = false, ?string $reply = null, array $extra = []): int
    {
        // Fixture rows only: parents not needed, and the test transaction is rolled back before the check.
        $this->withoutParentRows();
        $id = DB::table('supplier_inquiries')->insertGetId(array_merge([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'contact_name' => 'Test', 'message' => 'Hello',
            'consent_text_id' => 1, 'consent_given_at' => now(), 'is_spam_flagged' => $spam,
            'created_at' => Carbon::parse($created, 'Asia/Manila')->utc(), 'updated_at' => now(),
            'responded_at' => $responded ? Carbon::parse($responded, 'Asia/Manila')->utc() : null,
        ], $extra));
        if ($reply !== null) {
            $this->message($id, 'supplier', $reply);
        }

        return $id;
    }

    private function message(int $inquiryId, string $side, string $at): void
    {
        DB::table('inquiry_messages')->insert(['ulid' => (string) Str::ulid(), 'supplier_inquiry_id' => $inquiryId, 'sender_role' => $side,
            'body' => 'Thanks, we are free that day.', 'created_at' => Carbon::parse($at, 'Asia/Manila')->utc(), 'updated_at' => now()]);
    }

    /** A lead from an event request by $customer (a stranger by default), with one proposal per entry of $statuses. */
    private function lead(int $leadId, array $statuses, ?int $customer = null): void
    {
        $this->withoutParentRows();
        DB::table('event_requests')->insert(['id' => $leadId, 'ulid' => (string) Str::ulid(), 'customer_user_id' => $customer ?? User::factory()->create()->id,
            'event_type_id' => 1, 'location_id' => 1, 'event_date' => '2027-02-01', 'guest_count' => 50, 'consent_text_id' => 1,
            'consent_given_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        DB::table('lead_distributions')->insert(['id' => $leadId, 'ulid' => (string) Str::ulid(), 'event_request_id' => $leadId,
            'supplier_id' => $this->supplier->id, 'supplier_category_id' => 1, 'category_rank' => 1, 'distributed_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        foreach ($statuses as $status) {
            DB::table('supplier_proposals')->insert(['ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'lead_distribution_id' => $leadId,
                'event_request_id' => $leadId, 'title' => 'Quote', 'valid_until' => '2027-01-31', 'status' => $status,
                'sent_at' => $status === 'draft' ? null : now(), 'created_at' => now(), 'updated_at' => now()]);
        }
    }

    private function service(string $name): SupplierService
    {
        if (! SupplierCategory::exists()) {
            $this->seed(SupplierCategorySeeder::class);
        }

        return SupplierService::forceCreate(['ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id,
            'supplier_category_id' => SupplierCategory::value('id'), 'name' => $name]);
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
        $this->inquiry('2026-12-21 09:00', '2026-12-21 20:00', reply: '2026-12-21 19:00');
        $this->inquiry('2026-12-21 09:00', null, reply: '2026-12-23 08:00');
        $this->inquiry('2026-12-21 09:00', null);
        $this->inquiry('2026-12-21 09:00', '2026-12-21 10:00', spam: true);
        $this->lead(1, ['sent']);
        $this->lead(2, ['draft']);
        $this->service('Coverage');

        $this->award();

        $this->assertEquals([
            'work_published' => 5, 'profile_complete' => 20, 'verified' => 30, 'inquiry_answered_fast' => 10,
            'inquiry_answered' => 5, 'proposal_sent' => 5, 'offer_updated' => 1,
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
        foreach (['A', 'B', 'C', 'D', 'E', 'F', 'G'] as $name) {
            $this->service($name);
        }

        $this->award();

        // 4 works this week (cap 20) plus 1 last week; 1 point per offer, 5 a week.
        $this->assertSame(25, $this->byKind()['work_published']);
        $this->assertSame(5, $this->byKind()['offer_updated']);

        // Next week only a real new edit earns: offers not edited since (even the 2 cut by last week's cap) do not.
        Carbon::setTestNow(now()->addWeek());
        SupplierService::first()->touch();
        $this->award();
        $this->award();
        $this->assertSame(6, $this->byKind()['offer_updated']);
        // Work cut by last week's cap is not banked for this week either.
        $this->assertSame(25, $this->byKind()['work_published']);

        // A second edit of the same item in the same week earns nothing more.
        Carbon::setTestNow(now()->addHour());
        SupplierService::first()->touch();
        $this->award();
        $this->assertSame(6, $this->byKind()['offer_updated']);
    }

    public function test_visits_and_appreciations_do_not_make_old_work_earn_again(): void
    {
        $this->supplier = $this->publicSupplier();
        $items = [];
        for ($i = 0; $i < 6; $i++) {
            $items[] = $this->work('2026-12-22 09:0'.$i);
        }
        $this->award();
        $this->assertSame(20, $this->byKind()['work_published']); // the weekly cap; the other two are not banked

        Carbon::setTestNow(now()->addWeek());
        $visitor = User::factory()->create();
        foreach ($items as $item) {
            $this->postJson("/api/v1/portfolio/{$item->ulid}/views")->assertNoContent();
        }
        foreach ($items as $item) {
            $this->actingAs($visitor)->putJson("/api/v1/me/appreciations/{$item->ulid}")->assertNoContent();
        }
        $this->actingAs($visitor)->deleteJson("/api/v1/me/appreciations/{$items[5]->ulid}")->assertNoContent();
        $this->assertSame([1, 1], [$items[0]->fresh()->views_count, $items[0]->fresh()->appreciations_count]);

        $this->award();
        $this->assertSame(20, $this->byKind()['work_published']);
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
        Carbon::setTestNow(now()->addMinutes(6)); // past the 5-minute award throttle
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

    public function test_inquiry_points_need_a_real_reply_in_messages(): void
    {
        // Button only: nothing on foreventsPh shows a reply, so it earns nothing.
        $this->inquiry('2026-12-21 09:00', '2026-12-21 10:00');
        // Messages reply within 24 hours: fast.
        $this->inquiry('2026-12-21 09:00', null, reply: '2026-12-22 08:59');
        // Messages reply after 24 hours: answered.
        $this->inquiry('2026-12-21 09:00', null, reply: '2026-12-22 09:01');
        // Only the customer wrote: not answered.
        $this->message($this->inquiry('2026-12-21 09:00', null), 'customer', '2026-12-21 09:30');
        // Closed as spam: nothing, even with a fast reply.
        $this->inquiry('2026-12-21 09:00', null, reply: '2026-12-21 09:30', extra: ['outcome' => 'spam', 'status' => 'closed']);
        // Not 24 hours old yet: waits, so a self-sent inquiry closed as spam that day never earns.
        $this->inquiry('2026-12-23 08:00', null, reply: '2026-12-23 09:00');

        $this->award();
        $this->award();

        $this->assertEquals(['inquiry_answered_fast' => 10, 'inquiry_answered' => 5], $this->byKind());
    }

    public function test_inquiries_from_the_business_itself_earn_nothing(): void
    {
        $editor = $this->memberOf($this->supplier);
        // The owner's other business: its members count as self too.
        $sister = Supplier::factory()->create();
        $sisterMember = $this->memberOf($sister);
        $sister->members()->attach($this->owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);

        $this->inquiry('2026-12-21 09:00', null, reply: '2026-12-21 10:00', extra: ['customer_user_id' => $editor->id]);
        $this->inquiry('2026-12-21 09:00', null, reply: '2026-12-21 10:00', extra: ['customer_user_id' => $sisterMember->id]);
        $this->inquiry('2026-12-21 09:00', null, reply: '2026-12-21 10:00', extra: ['contact_email' => strtoupper($this->owner->email)]);
        $this->lead(1, ['sent'], customer: $editor->id);
        $this->award();
        $this->assertSame([], $this->byKind());

        // A real customer still earns.
        $this->inquiry('2026-12-21 09:00', null, reply: '2026-12-21 10:00', extra: ['contact_email' => 'customer@example.com']);
        $this->award();
        $this->assertSame(['inquiry_answered_fast' => 10], $this->byKind());
    }

    public function test_inquiry_points_are_capped_at_50_a_week(): void
    {
        for ($i = 0; $i < 7; $i++) {
            $this->inquiry('2026-12-21 09:00', null, reply: '2026-12-21 10:00');
        }
        $this->award();
        $this->assertSame(50, array_sum($this->byKind()));
    }

    public function test_send_withdraw_send_earns_once_per_lead(): void
    {
        $this->lead(1, ['withdrawn', 'withdrawn', 'sent']);
        $this->award();
        $this->award();
        $this->assertSame(['proposal_sent' => 5], $this->byKind());
        $this->assertSame(1, SupplierPointEvent::where('source_type', 'lead_distribution')->where('source_id', 1)->count());
    }

    public function test_after_the_first_run_old_sources_land_in_the_current_week(): void
    {
        // First run: history dated truthfully.
        $this->work('2026-12-08 09:00');
        $this->award();
        $this->assertSame('2026-12-07', SupplierPointEvent::first()->week_start->toDateString());

        // Later: old work shown now, an old verification and an old inquiry reply count this week; an offer edit from a
        // past week is not banked.
        $this->work('2026-11-02 09:00', 'hidden')->forceFill(['visibility' => 'visible'])->saveQuietly();
        $this->supplier->forceFill(['verification_status' => VerificationStatus::Verified, 'verified_at' => Carbon::parse('2026-11-01')])->saveQuietly();
        $this->inquiry('2026-11-01 09:00', null, reply: '2026-11-03 10:00');
        $this->service('Old')->forceFill(['updated_at' => Carbon::parse('2026-11-01')])->saveQuietly();
        $this->award();

        $weeks = SupplierPointEvent::where('kind', '!=', 'work_published')->pluck('week_start')->map->toDateString()->unique()->values()->all();
        $this->assertSame(['2026-12-21'], $weeks);
        $this->assertSame(2, SupplierPointEvent::where('kind', 'work_published')->count());
        $this->assertSame('2026-12-21', SupplierPointEvent::where('kind', 'work_published')->latest('id')->first()->week_start->toDateString());

        $this->assertArrayNotHasKey('offer_updated', $this->byKind());
        $this->assertSame(['inquiry_answered', 'verified'], SupplierPointEvent::where('kind', '!=', 'work_published')->orderBy('kind')->pluck('kind')->all());
    }

    public function test_a_sunday_night_and_a_monday_midnight_fall_in_different_manila_weeks(): void
    {
        $this->work('2026-12-20 23:59');
        $this->work('2026-12-21 00:00');
        $this->award();
        $this->assertSame(['2026-12-14', '2026-12-21'], SupplierPointEvent::orderBy('week_start')->pluck('week_start')->map->toDateString()->all());
    }

    public function test_the_same_photo_or_video_earns_once_after_delete_and_upload_again(): void
    {
        $this->publicPhoto($this->supplier, ['created_at' => now()])->delete();
        $this->publicPhoto($this->supplier, ['created_at' => now()]); // same checksum
        $this->work('2026-12-22 09:00', url: 'https://youtu.be/abc');
        $this->award();
        $this->work('2026-12-22 10:00', url: 'https://youtu.be/abc');
        $this->award();
        $this->assertSame(['work_published' => 10], $this->byKind());
    }

    public function test_work_an_admin_removes_gives_its_points_back(): void
    {
        $item = $this->work('2026-12-22 09:00');
        $this->work('2026-12-22 09:30');
        $this->award();
        $item->forceFill(['moderation_status' => 'removed'])->saveQuietly();
        $this->award();
        $this->assertSame(['work_published' => 5], $this->byKind());
    }

    public function test_once_only_awards_stay_once_and_suspended_businesses_earn_nothing(): void
    {
        $this->supplier->forceFill(['completeness_score' => 100, 'verification_status' => VerificationStatus::Verified, 'verified_at' => now()])->saveQuietly();
        $this->award();
        $this->supplier->forceFill(['completeness_score' => 80, 'verification_status' => VerificationStatus::NotSubmitted])->saveQuietly();
        $this->award();
        Carbon::setTestNow(now()->addWeeks(2));
        $this->supplier->forceFill(['completeness_score' => 100, 'verification_status' => VerificationStatus::Verified, 'verified_at' => now()])->saveQuietly();
        $this->award();
        $this->assertSame(['profile_complete' => 20, 'verified' => 30], $this->byKind());

        $this->supplier->forceFill(['status' => SupplierStatus::Suspended])->saveQuietly();
        $this->work(now()->timezone('Asia/Manila')->toDateTimeString());
        $this->award();
        $this->assertSame(2, SupplierPointEvent::count());
    }

    public function test_reading_points_awards_at_most_every_five_minutes(): void
    {
        $this->work('2026-12-23 09:00');
        $this->actingAs($this->owner)->getJson($this->url())->assertOk()->assertJsonPath('data.total', 5);
        $this->work('2026-12-23 09:30');
        $this->actingAs($this->owner)->getJson($this->url())->assertOk()->assertJsonPath('data.total', 5);
        Carbon::setTestNow(now()->addMinutes(6));
        $this->actingAs($this->owner)->getJson($this->url())->assertOk()->assertJsonPath('data.total', 10);
    }

    public function test_points_appear_in_no_public_listing(): void
    {
        $this->supplier = $this->publicSupplier();
        $this->work('2026-12-22 09:00');
        $this->award();
        $payload = $this->getJson('/api/v1/suppliers')->assertOk()->getContent();
        $this->assertStringNotContainsString('points', $payload);
        $this->assertStringNotContainsString('streak', $payload);
    }
}
