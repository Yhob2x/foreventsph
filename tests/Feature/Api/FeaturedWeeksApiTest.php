<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\PaymentStatus;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Models\AuditLog;
use App\Models\FeaturedPlacement;
use App\Models\Location;
use App\Models\PlatformSetting;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierSubscription;
use App\Models\User;
use App\Services\Billing\FeaturedPlacementService;
use App\Services\Billing\FeaturedWeekService;
use App\Services\Billing\SubscriptionService;
use App\Services\Suppliers\SupplierProfileService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\BillingFixtures;
use Tests\TestCase;

/** WP-4.9: one week above the results, for one category in one town, bought by the supplier (BR-376). */
class FeaturedWeeksApiTest extends TestCase
{
    use BillingFixtures, RefreshDatabase;

    /** Wednesday noon in Manila. The Mondays that can be booked: January 11, 18 and 25, February 1. */
    private const NOW = '2027-01-06 04:00:00';

    private const MONDAY = '2027-01-11';

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(self::NOW);
        $this->setting(FeaturedWeekService::MIN_BUSINESSES_KEY, 1);
        $this->setting(FeaturedWeekService::PRICE_KEY, '199.00');
        $this->pro($this->supplier);
    }

    // Payments that are not for a plan

    public function test_a_waiting_week_payment_neither_keeps_an_expired_plan_nor_blocks_a_plan_payment(): void
    {
        SupplierSubscription::query()->forceDelete();
        $this->confirmed('pro');
        $subscription = SupplierSubscription::sole();
        $this->travelTo($subscription->current_period_end->copy()->addDays(3));
        $this->book(['starts_on' => $this->nextMonday()])->assertCreated();
        $this->travelTo($subscription->current_period_end->copy()->addDays(8));
        $this->assertFalse($subscription->fresh()->grantsPlanNow());
        app(SubscriptionService::class)->advance();
        app(SubscriptionService::class)->advance();
        $this->assertSame('expired', $subscription->fresh()->status->value);

        $this->actingAs($this->owner)->getJson($this->url('billing'))->assertOk()->assertJsonPath('data.pending_payment', null)
            ->assertJsonPath('data.payments.0.purpose', 'featured_week')->assertJsonPath('data.payments.0.plan', null);
        $this->checkout('pro')->assertCreated();
    }

    public function test_a_waiting_plan_payment_does_not_stop_a_week(): void
    {
        $this->checkout('pro')->assertCreated();
        $this->book()->assertCreated();
        $this->assertSame(2, SubscriptionPayment::where('status', PaymentStatus::Pending)->count());
    }

    public function test_payment_lists_open_with_a_week_payment_in_them(): void
    {
        $this->book()->assertCreated();
        $this->actingAs($this->admin)->getJson('/api/v1/admin/payments?q=REF-WEEK')->assertOk()
            ->assertJsonPath('data.0.week.category.slug', 'photography')->assertJsonPath('data.0.week.starts_on', self::MONDAY)
            ->assertJsonPath('data.0.week.ends_on', '2027-01-17')->assertJsonPath('data.0.week.state', 'waiting')->assertJsonPath('data.0.take_back_ends_at', null);
        $this->actingAs($this->owner)->getJson($this->url('team/activity'))->assertOk()->assertJsonPath('data.0.action', 'payment.submitted');
    }

    public function test_week_states(): void
    {
        $this->assertSame('waiting', $this->week()['state']);
        $this->travelTo('2027-01-10 16:00:00'); // the first second of Monday in Manila
        $this->assertSame('rebook', $this->week()['state'] ?? null);
        $payment = SubscriptionPayment::where('purpose', 'featured_week')->sole();
        $payment->forceFill(['status' => PaymentStatus::Void])->save();
        $this->assertSame('closed', $this->placement()->weekState());
        $payment->forceFill(['status' => PaymentStatus::Confirmed])->save();
        $this->placement()->forceFill(['booked_at' => now()])->save();
        $this->assertSame('running', $this->placement()->weekState());
        $this->travelTo('2027-01-17 15:59:59');
        $this->assertSame('running', $this->placement()->weekState());
        $this->travelTo('2027-01-17 16:00:00');
        $this->assertSame('ended', $this->placement()->weekState());
    }

    // Booking

    public function test_a_pro_business_books_a_week_and_the_place_is_held(): void
    {
        $this->setting(FeaturedWeekService::PRICE_KEY, '250.00');
        $this->actingAs($this->owner)->getJson($this->url('featured-weeks'))->assertOk()
            ->assertJsonPath('data.price', '250.00')->assertJsonPath('data.open', true)->assertJsonPath('data.on_plan', true)->assertJsonPath('data.public', true)
            ->assertJsonPath('data.categories.0.slug', 'photography')->assertJsonPath('data.towns.0.slug', 'kabankalan-city')->assertJsonPath('data.weeks', []);
        $this->book()->assertCreated()->assertJsonPath('data.amount', '250.00')->assertJsonPath('data.status', 'pending')->assertJsonPath('data.week.state', 'waiting');
        $placement = $this->placement();
        $this->assertSame(['2027-01-10 16:00:00', '2027-01-17 16:00:00'], [$placement->starts_at->toDateTimeString(), $placement->ends_at->toDateTimeString()]);
        $this->assertSame([2, 'yours'], [$this->choices()['weeks'][0]['free'], $this->choices()['weeks'][0]['reason']]);
        $this->travelTo('2027-01-10 15:00:00');
        $this->actingAs($this->admin)->getJson('/api/v1/admin/featured')->assertOk()->assertJsonPath('data.0.week', 'waiting')
            ->assertJsonPath('data.0.showing', false)->assertJsonPath('data.0.payment_reference', 'REF-WEEK-1');
        $this->postJson("/api/v1/admin/featured/{$placement->ulid}/end", ['reason' => 'Not the way to do it'])->assertStatus(409);
    }

    public function test_what_can_be_booked(): void
    {
        foreach (['2027-01-04', '2027-01-06', '2027-02-08', '2027-01-12'] as $date) { // this week, no Monday, the 5th week, a Tuesday
            $this->book(['starts_on' => $date])->assertUnprocessable()->assertJsonValidationErrors('starts_on', 'error.details');
        }
        $this->seedTown('province', 'negros-occidental', LocationType::Province);
        $this->supplier->serviceAreas()->attach(Location::where('slug', 'negros-occidental')->sole()->id);
        $this->seedTown('other', 'bacolod-city');
        $this->book(['location' => 'negros-occidental'])->assertUnprocessable();
        $this->book(['location' => 'bacolod-city'])->assertUnprocessable()->assertJsonValidationErrors('location', 'error.details');
        $this->book(['category' => 'catering'])->assertUnprocessable()->assertJsonValidationErrors('category', 'error.details');
        $this->setting(FeaturedWeekService::MIN_BUSINESSES_KEY, 2);
        $this->book()->assertUnprocessable()->assertJsonValidationErrors('location', 'error.details');
        $this->publicSupplier();
        $this->assertSame(2, $this->choices()['listed']);

        $editor = User::factory()->create()->assignRole('supplier');
        $this->supplier->members()->attach($editor->id, ['role' => SupplierMemberRole::Staff->value, 'accepted_at' => now()]);
        $this->actingAs($editor)->getJson($this->url('featured-weeks'))->assertOk();
        $this->actingAs($editor)->postJson($this->url('featured-weeks'), $this->weekBody())->assertForbidden();
        $this->actingAs(User::factory()->create()->assignRole('supplier'))->getJson($this->url('featured-weeks'))->assertNotFound();

        $this->supplier->forceFill(['status' => SupplierStatus::Unpublished])->save();
        $this->book()->assertUnprocessable();
        $this->supplier->forceFill(['status' => SupplierStatus::Suspended])->save();
        $this->book()->assertStatus(409);
        $this->supplier->forceFill(['status' => SupplierStatus::Published])->save();

        PlatformSetting::where('setting_key', SubscriptionService::INSTRUCTIONS_KEY)->update(['value' => json_encode('')]);
        $this->book()->assertUnprocessable();
        PlatformSetting::where('setting_key', SubscriptionService::INSTRUCTIONS_KEY)->update(['value' => json_encode('GCash (test)')]);
        app(SubscriptionService::class)->end($this->supplier->subscriptions()->sole(), $this->admin, 'Test ended');
        $this->book()->assertForbidden()->assertJsonPath('error.code', 'PREMIUM_REQUIRED');
        $this->assertSame(0, SubscriptionPayment::count());
    }

    public function test_a_business_that_serves_the_whole_province_can_choose_its_towns(): void
    {
        $province = $this->seedTown('Negros Occidental', 'negros-occidental', LocationType::Province);
        $this->seedTown('Himamaylan', 'himamaylan-city', province: $province);
        $this->supplier->serviceAreas()->sync([$province->id]);
        $this->assertSame(['himamaylan-city'], $this->actingAs($this->owner)->getJson($this->url('featured-weeks'))->json('data.towns.*.slug'));
        $this->book(['location' => 'himamaylan-city'])->assertCreated();
    }

    public function test_three_places_count_admin_places_and_held_weeks(): void
    {
        [$a, $b, $c] = [$this->buyer(), $this->buyer(), $this->buyer()];
        $this->bookFor($a)->assertCreated();
        $this->bookFor($b)->assertCreated();
        $this->assertSame(1, $this->choices()['weeks'][0]['free']);
        $give = fn (Supplier $supplier, array $scope) => $this->actingAs($this->admin)->postJson('/api/v1/admin/featured', [
            'supplier' => $supplier->slug, 'starts_at' => '2027-01-13T00:00:00+08:00', 'ends_at' => '2027-01-14T00:00:00+08:00', 'reason' => 'Test place', 'no_payment' => true, ...$scope,
        ]);
        $give($c, ['category' => 'photography'])->assertCreated(); // wider: does not count
        $this->assertSame(1, $this->choices()['weeks'][0]['free']);
        $give($c, ['category' => 'photography', 'location' => 'kabankalan-city'])->assertCreated();
        $this->assertSame([0, 'full'], array_values(array_slice($this->choices()['weeks'][0], 1)));
        $this->book()->assertStatus(409)->assertJsonPath('error.code', 'WEEK_TAKEN');
        $give($this->buyer(), ['category' => 'photography', 'location' => 'kabankalan-city'])->assertUnprocessable();
        $this->assertNull($this->choices()['weeks'][1]['reason']);
        $this->assertSame(2, SubscriptionPayment::count());
    }

    public function test_two_weeks_in_any_four_per_owner(): void
    {
        $this->booked();
        $this->booked('2027-01-18');
        $this->assertSame(['yours', 'yours', 'limit', 'limit'], array_column($this->choices()['weeks'], 'reason'));
        $this->book(['starts_on' => '2027-02-01'])->assertUnprocessable();

        // Another business of this owner counts as the same one, also when it offers a week the first did not take.
        $second = $this->buyer($this->owner);
        $this->bookFor($second, ['starts_on' => '2027-01-25'], $this->owner)->assertUnprocessable();
        $this->bookFor($second, [], $this->owner)->assertUnprocessable();
        $town = $this->seedTown('Sipalay', 'sipalay-city');
        $second->serviceAreas()->attach($town->id);
        $this->bookFor($second, ['location' => 'sipalay-city'], $this->owner)->assertCreated();

        // January 11 and 18 are two of the four weeks up to February 7. The week after that is free again.
        $this->travelTo('2027-01-13 04:00:00');
        $this->assertSame([['2027-01-18', 'yours'], ['2027-01-25', 'limit'], ['2027-02-01', 'limit'], ['2027-02-08', null]],
            array_map(fn (array $week) => [$week['starts_on'], $week['reason']], $this->choices()['weeks']));
    }

    public function test_only_one_week_payment_waits_and_withdrawing_it_frees_the_place(): void
    {
        $id = $this->book()->assertCreated()->json('data.id');
        $this->book(['starts_on' => '2027-01-18'])->assertStatus(409)->assertJsonPath('error.code', 'PAYMENT_PENDING');
        $this->postJson($this->url("billing/payments/{$id}/withdraw"))->assertOk()->assertJsonPath('data.week.state', 'closed');
        $this->assertSame(3, $this->choices()['weeks'][0]['free']);
        $this->book()->assertCreated();
    }

    public function test_the_same_key_books_once(): void
    {
        $key = (string) Str::uuid();
        $id = $this->book(['idempotency_key' => $key])->assertCreated()->json('data.id');
        $this->book(['idempotency_key' => $key])->assertOk()->assertJsonPath('data.id', $id);
        $this->bookFor($this->buyer(), ['idempotency_key' => $key])->assertStatus(409)->assertJsonPath('error.code', 'IDEMPOTENCY_KEY_REUSED');
        $this->assertSame(1, FeaturedPlacement::count());
    }

    // Confirming, moving and refunding

    public function test_confirming_in_time_books_the_week_and_leaves_the_plan_alone(): void
    {
        $end = $this->supplier->subscriptions()->sole()->current_period_end;
        $id = $this->book()->assertCreated()->json('data.id');
        $this->confirm($id)->assertOk()->assertJsonPath('data.week.state', 'booked')->assertJsonPath('data.status', 'confirmed');
        $this->confirm($id)->assertOk();
        $this->assertTrue($end->equalTo($this->supplier->subscriptions()->sole()->current_period_end));
        $this->assertSame(1, DB::table('payment_transactions')->count());
        $this->assertSame(1, $this->owner->notifications()->where('data->type', 'payment_confirmed')->count());
        $this->assertStringContainsString('January 11 to January 17, 2027', $this->owner->notifications()->where('data->type', 'payment_confirmed')->sole()->data['body']);
        $income = $this->getJson('/api/v1/admin/payments/summary')->assertOk()->json('data.0');
        $this->assertSame(['199.00', '199.00'], [$income['total'], $income['featured']]);
    }

    public function test_confirming_after_the_start_lets_the_supplier_choose_again(): void
    {
        $id = $this->book()->assertCreated()->json('data.id');
        $this->travelTo('2027-01-11 01:00:00');
        $this->artisan('subscriptions:advance')->assertSuccessful();
        $this->artisan('subscriptions:advance')->assertSuccessful();
        $this->assertSame(1, $this->owner->notifications()->where('data->type', 'featured.missed')->count());
        $this->confirm($id)->assertOk()->assertJsonPath('data.week.state', 'rebook')->assertJsonPath('data.week.suggested_refund', '199.00');
        $this->assertSame([], $this->featured());

        // The plan ended and too few businesses are listed: the paid week can still be moved.
        app(SubscriptionService::class)->end($this->supplier->subscriptions()->sole(), $this->admin, 'Test ended');
        $this->setting(FeaturedWeekService::MIN_BUSINESSES_KEY, 9);
        $this->move('2027-01-11')->assertUnprocessable();
        $this->move('2027-01-18')->assertOk()->assertJsonPath('data.state', 'booked');
        $this->move('2027-01-25')->assertStatus(409);
        $this->assertSame('2027-01-24', SubscriptionPayment::sole()->period_end->toDateString());
        $this->travelTo('2027-01-18 01:00:00');
        $this->assertSame([$this->supplier->slug], $this->featured());
    }

    public function test_a_missed_week_whose_payment_still_waits_is_held_again(): void
    {
        $id = $this->book()->assertCreated()->json('data.id');
        $this->move('2027-01-18')->assertStatus(409); // still on time
        $this->travelTo('2027-01-12 01:00:00');
        foreach ([$this->buyer(), $this->buyer(), $this->buyer()] as $other) {
            $this->bookFor($other, ['starts_on' => '2027-01-18'])->assertCreated();
        }
        $this->move('2027-01-18')->assertStatus(409)->assertJsonPath('error.code', 'WEEK_TAKEN');
        $this->move('2027-01-25')->assertOk()->assertJsonPath('data.state', 'waiting');
        $this->confirm($id)->assertOk()->assertJsonPath('data.week.state', 'booked');
    }

    public function test_rejecting_frees_the_place(): void
    {
        $id = $this->book()->assertCreated()->json('data.id');
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$id}/reject", ['reason' => 'No such reference'])->assertOk()->assertJsonPath('data.week.state', 'closed');
        $this->assertSame(3, $this->choices()['weeks'][0]['free']);
        $this->assertStringContainsString('its place is free again', $this->owner->notifications()->where('data->type', 'payment_rejected')->sole()->data['body']);
    }

    public function test_a_full_refund_before_the_start_cancels_the_place_and_a_later_one_does_not(): void
    {
        $id = $this->booked();
        $this->refund($id, '100')->assertOk()->assertJsonPath('data.week.state', 'booked')->assertJsonPath('data.week.suggested_refund', '99.00');
        $this->refund($id, '99', ['take_back' => true])->assertUnprocessable();
        $this->refund($id, '99')->assertOk()->assertJsonPath('data.week.state', 'closed')->assertJsonPath('data.week.suggested_refund', '0.00');
        $this->assertSame(3, $this->choices()['weeks'][0]['free']);
        $this->assertStringContainsString('Your featured week is cancelled.', $this->owner->notifications()->where('data->type', 'payment_refunded')->latest('created_at')->get()->pluck('data.body')->implode(' '));

        $second = $this->booked('2027-01-18');
        $this->travelTo('2027-01-20 01:00:00');
        $this->refund($second, '199')->assertOk()->assertJsonPath('data.week.state', 'running');
        $this->assertSame([$this->supplier->slug], $this->featured());
        $this->assertSame('0.00', $this->getJson('/api/v1/admin/payments/summary')->json('data.0.featured'));
    }

    public function test_ending_a_week_by_hand_tells_the_views_and_suggests_the_days_lost(): void
    {
        $id = $this->booked();
        $this->assertSame('199.00', $this->adminWeek($id)['suggested_refund']);
        $this->travelTo('2027-01-14 04:00:00'); // Thursday noon in Manila
        $this->assertSame('0.00', $this->adminWeek($id)['suggested_refund']);
        $this->placement()->forceFill(['profile_views' => 1])->save();
        $this->actingAs($this->admin)->postJson("/api/v1/admin/featured/{$this->placement()->ulid}/end", ['reason' => 'We change this page'])->assertOk();
        $this->assertSame('113.71', $this->adminWeek($id)['suggested_refund']); // Thursday to Sunday
        $this->assertSame([], $this->featured());
        $this->assertStringContainsString('1 profile view came from it. Reason: We change this page', $this->owner->notifications()->where('data->type', 'featured.ended')->sole()->data['body']);
        $this->travelTo('2027-01-19 01:00:00');
        app(FeaturedWeekService::class)->notices();
        $this->assertSame(0, $this->owner->notifications()->where('data->type', 'featured.report')->count()); // already told
        $this->assertSame('ended', $this->adminWeek($id)['state']);
    }

    public function test_a_week_we_cancel_before_its_start_can_be_moved_or_refunded(): void
    {
        $id = $this->booked();
        $this->actingAs($this->admin)->postJson("/api/v1/admin/featured/{$this->placement()->ulid}/end", ['reason' => 'We change this page'])->assertOk();
        $this->assertSame(['rebook', '199.00'], [$this->adminWeek($id)['state'], $this->adminWeek($id)['suggested_refund']]);
        $this->travelTo('2027-01-12 01:00:00');
        app(FeaturedWeekService::class)->notices();
        $this->assertSame(0, $this->owner->notifications()->where('data->type', 'featured.missed')->count());
        $this->move('2027-01-25')->assertOk()->assertJsonPath('data.state', 'booked');
    }

    public function test_asking_for_a_refund_is_listed_for_the_admin_and_changes_nothing_else(): void
    {
        $id = $this->book()->assertCreated()->json('data.id');
        $ask = fn () => $this->actingAs($this->owner)->postJson($this->url("featured-weeks/{$this->placement()->ulid}/refund-request"));
        $ask()->assertStatus(409); // withdraw it instead
        $this->confirm($id)->assertOk();
        $ask()->assertOk()->assertJsonPath('data.refund_requested', true)->assertJsonPath('data.state', 'booked');
        $ask()->assertOk();
        $this->assertSame(1, AuditLog::where('action', 'featured.refund_requested')->count());
        $this->actingAs($this->admin)->getJson('/api/v1/admin/payments?status=refund_asked')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $id);
        $this->refund($id, '199')->assertOk();
        $this->getJson('/api/v1/admin/payments?status=refund_asked')->assertOk()->assertJsonCount(0, 'data');

        $stranger = $this->buyer();
        $this->actingAs($stranger->members()->sole())->postJson("/api/v1/supplier/businesses/{$stranger->ulid}/featured-weeks/{$this->placement()->ulid}/refund-request")->assertNotFound();
    }

    public function test_a_deleted_business_leaves_its_weeks(): void
    {
        $this->booked();
        $this->book(['starts_on' => '2027-01-18'])->assertCreated();
        app(SupplierProfileService::class)->delete($this->supplier, $this->owner);
        $this->assertSame(0, FeaturedPlacement::query()->takesPlace()->count());
        $this->travelTo('2027-01-26 01:00:00');
        app(FeaturedWeekService::class)->notices();
        $this->actingAs($this->admin)->getJson('/api/v1/admin/payments?status=all')->assertOk()->assertJsonCount(2, 'data');
    }

    // Who shows

    public function test_a_booked_week_shows_from_monday_to_sunday_and_changes_no_order(): void
    {
        $this->publicSupplier(attributes: ['completeness_score' => 100]);
        $order = $this->getJson('/api/v1/suppliers?category=photography')->json('data.*.slug');
        $this->booked();
        $this->travelTo('2027-01-10 15:59:59');
        $this->assertSame([], $this->featured());
        $this->travelTo('2027-01-10 16:00:00');
        $this->getJson('/api/v1/featured?category=photography&location=kabankalan-city')->assertOk()
            ->assertJsonPath('data.0.label', 'Featured')->assertJsonPath('data.0.place', $this->placement()->ulid)->assertJsonPath('data.0.supplier.slug', $this->supplier->slug);
        $this->assertSame([$this->supplier->slug], $this->featured('category=photography'));
        $this->assertSame([], $this->featured('location=kabankalan-city'));
        $this->assertSame([], $this->featured(''));
        $this->assertSame([], $this->featured('category=catering&location=kabankalan-city'));
        $this->assertSame($order, $this->getJson('/api/v1/suppliers?category=photography')->json('data.*.slug'));
        $this->travelTo('2027-01-17 15:59:59');
        $this->assertCount(1, $this->featured());
        $this->travelTo('2027-01-17 16:00:00');
        $this->assertSame([], $this->featured());
    }

    public function test_a_booked_week_needs_a_public_matching_business_but_no_plan(): void
    {
        $this->booked();
        $this->travelTo('2027-01-12 01:00:00');
        app(SubscriptionService::class)->end($this->supplier->subscriptions()->sole(), $this->admin, 'Test ended');
        $this->setting(FeaturedWeekService::MIN_BUSINESSES_KEY, 9);
        $this->assertCount(1, $this->featured());
        $this->supplier->forceFill(['status' => SupplierStatus::Unpublished])->save();
        $this->assertSame([], $this->featured());
        $this->supplier->forceFill(['status' => SupplierStatus::Published])->save();
        $this->assertCount(1, $this->featured());

        $areas = $this->supplier->serviceAreas()->pluck('locations.id');
        $this->supplier->serviceAreas()->sync([$this->seedTown('Sipalay', 'sipalay-city')->id]);
        $this->assertSame([], $this->featured());
        $this->assertSame([], $this->featured('category=photography'));
        $this->supplier->serviceAreas()->sync($areas);
        $this->supplier->categories()->sync([SupplierCategory::where('slug', 'catering')->sole()->id => ['is_primary' => true, 'sort_order' => 0]]);
        $this->assertSame([], $this->featured());
    }

    public function test_a_week_keeps_its_town_when_the_plan_that_allowed_it_ends(): void
    {
        $this->supplier->serviceAreas()->attach(array_map(fn (int $i) => $this->seedTown("Town {$i}", "town-{$i}")->id, range(1, 4)));
        $this->bookedFor($this->supplier, 'town-4');
        app(SubscriptionService::class)->end($this->supplier->subscriptions()->sole(), $this->admin, 'Test ended');
        $this->assertFalse($this->supplier->serviceAreas()->where('slug', 'town-4')->exists());
        $this->travelTo('2027-01-12 01:00:00');
        $this->assertCount(1, $this->featured('category=photography&location=town-4'));

        $this->placement()->forceFill(['booked_at' => null])->save(); // as when it was checked too late
        $this->actingAs($this->owner)->getJson($this->url('featured-weeks/options?category=photography&location=town-4'))->assertOk();
        $this->move('2027-01-18')->assertOk()->assertJsonPath('data.state', 'booked');
        // A town the supplier removed itself does not show.
        $this->travelTo('2027-01-19 01:00:00');
        $this->supplier->allServiceAreas()->detach(Location::where('slug', 'town-4')->sole()->id);
        $this->assertSame([], $this->featured('category=photography&location=town-4'));
    }

    public function test_an_asked_refund_leaves_the_list_when_nothing_is_left_to_give_back(): void
    {
        $listed = fn () => count($this->actingAs($this->admin)->getJson('/api/v1/admin/payments?status=refund_asked')->assertOk()->json('data'));
        $ask = fn () => $this->actingAs($this->owner)->postJson($this->url("featured-weeks/{$this->placement()->ulid}/refund-request"))->assertOk();
        $id = $this->book()->json('data.id');
        $this->travelTo('2027-01-12 01:00:00');
        $ask();
        $this->assertTrue($this->week()['payment_pending']);
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$id}/reject", ['reason' => 'No money arrived'])->assertOk();
        $this->assertSame(0, $listed());

        $this->booked('2027-01-18');
        $ask();
        $this->assertSame(1, $listed());
        $this->travelTo('2027-01-19 01:00:00'); // it runs
        $this->assertSame(0, $listed());
        $this->assertFalse($this->week()['refund_requested']);
    }

    public function test_weeks_in_two_towns_take_turns_on_a_search_without_a_town(): void
    {
        $this->supplier->serviceAreas()->attach($this->seedTown('Town 1', 'town-1')->id);
        $this->booked();
        $this->bookedFor($this->supplier, 'town-1');
        $places = [];
        // More days than a week has, so the test does not depend on the ids: the week is stretched.
        FeaturedPlacement::query()->update(['ends_at' => '2027-04-01 00:00:00']);
        foreach (range(0, 39) as $day) {
            $this->travelTo(now()->parse('2027-01-11 01:00:00')->addDays($day));
            $places[] = $this->getJson('/api/v1/featured?category=photography')->assertJsonCount(1, 'data')->json('data.0.place');
        }
        $this->assertCount(2, array_unique($places));
    }

    public function test_places_take_turns_on_a_search_without_a_town(): void
    {
        $province = $this->seedTown('Negros Occidental', 'negros-occidental', LocationType::Province);
        $towns = array_map(fn (int $i) => $this->seedTown("Town {$i}", "town-{$i}", province: $province), range(1, 3));
        $buyers = [];
        foreach (range(0, 6) as $i) {
            $buyers[] = $buyer = $this->buyer();
            $buyer->serviceAreas()->attach(array_map(fn (Location $town) => $town->id, $towns));
            $this->bookedFor($buyer, $towns[intdiv($i, 3)]->slug);
        }
        $this->bookedFor($buyers[0], 'town-3'); // a second town gives no second turn
        $this->travelTo('2027-01-10 17:00:00');
        $seen = [];
        for ($day = 0; $day < 7; $day++) {
            $today = $this->featured('category=photography');
            $this->assertCount(3, $today);
            $this->assertSame($today, $this->featured('category=photography&location=negros-occidental'));
            $seen = [...$seen, ...$today];
            $this->travel(1)->days();
        }
        $times = array_count_values($seen);
        $this->assertEqualsCanonicalizing(array_map(fn (Supplier $s) => $s->slug, $buyers), array_keys($times));
        $this->assertSame([3], array_values(array_unique($times)));

        // One that went offline leaves its place to the next.
        $this->travelTo('2027-01-10 17:00:00');
        Supplier::where('slug', $this->featured('category=photography')[0])->sole()->forceFill(['status' => SupplierStatus::Unpublished])->save();
        $this->assertCount(3, $this->featured('category=photography'));
        // So does one the words do not match.
        $buyers[6]->forceFill(['name' => 'Moonrise Portraits'])->save();
        $this->assertSame([$buyers[6]->slug], $this->featured('category=photography&q=Moonrise&exact=1'));
    }

    public function test_weeks_stay_out_of_event_plan_suggestions(): void
    {
        $this->booked();
        $this->travelTo('2027-01-12 01:00:00');
        [$category, $town] = [SupplierCategory::where('slug', 'photography')->sole(), Location::where('slug', 'kabankalan-city')->sole()];
        $places = app(FeaturedPlacementService::class);
        $this->assertCount(1, $places->live($category, $town));
        $this->assertCount(0, $places->live($category, $town, withWeeks: false));
    }

    public function test_admin_places_never_push_out_a_bought_week(): void
    {
        foreach (range(1, 3) as $i) {
            $this->actingAs($this->admin)->postJson('/api/v1/admin/featured', ['supplier' => $this->buyer()->slug, 'category' => 'photography',
                'starts_at' => self::NOW, 'ends_at' => '2027-02-01', 'reason' => 'Test place', 'no_payment' => true])->assertCreated();
        }
        $this->booked();
        $this->travelTo('2027-01-12 01:00:00');
        foreach (['category=photography', 'category=photography&location=kabankalan-city'] as $search) {
            $shown = $this->featured($search);
            $this->assertCount(3, $shown);
            $this->assertSame($this->supplier->slug, $shown[0]);
        }
    }

    // Views and notices

    public function test_views_from_the_place_are_counted_and_reported_once(): void
    {
        $this->booked();
        $other = $this->buyer();
        $this->travelTo('2027-01-12 01:00:00');
        $place = $this->placement()->ulid;
        $view = fn (Supplier $supplier, string $ip) => $this->withServerVariables(['REMOTE_ADDR' => $ip])
            ->postJson("/api/v1/suppliers/{$supplier->slug}/views", ['ref' => 'featured', 'place' => $place])->assertNoContent();
        $this->app['auth']->forgetGuards();
        $view($this->supplier, '10.0.0.1');
        $view($this->supplier, '10.0.0.1');
        $view($this->supplier, '10.0.0.2');
        $view($other, '10.0.0.3'); // not its place
        $this->assertSame(2, $this->placement()->profile_views);
        $this->actingAs($this->owner);
        $view($this->supplier, '10.0.0.4');
        $this->assertSame(2, $this->placement()->profile_views);
        $this->assertSame(2, (int) DB::table('supplier_daily_stats')->where('supplier_id', $this->supplier->id)->sum('featured_views'));

        $report = fn () => $this->owner->notifications()->where('data->type', 'featured.report');
        $this->artisan('subscriptions:advance')->assertSuccessful();
        $this->assertSame(0, $report()->count());
        $this->travelTo('2027-01-17 16:00:00');
        $this->artisan('subscriptions:advance')->assertSuccessful();
        $this->artisan('subscriptions:advance')->assertSuccessful();
        $this->assertStringEndsWith('January 11 to January 17, 2027. 2 profile views came from it.', $report()->sole()->data['body']);
        $this->actingAs($this->owner)->getJson($this->url('featured-weeks'))->assertJsonPath('data.weeks.0.profile_views', 2)->assertJsonPath('data.weeks.0.state', 'ended');
    }

    // Settings

    public function test_only_a_super_admin_changes_the_price_and_the_list_size(): void
    {
        $save = fn (array $data) => $this->actingAs($this->admin)->patchJson('/api/v1/admin/billing-settings', $data);
        $save(['featured_week_price' => 0])->assertUnprocessable();
        $save(['featured_week_min_businesses' => 0])->assertUnprocessable();
        $save(['featured_week_price' => '249.5', 'featured_week_min_businesses' => 5])->assertOk()
            ->assertJsonPath('data.settings.featured_week_price', '249.50')->assertJsonPath('data.settings.featured_week_min_businesses', 5);
        $this->assertSame(['249.50', 5], [FeaturedWeekService::price(), FeaturedWeekService::minBusinesses()]);
        $plain = User::factory()->create();
        $plain->assignRole('admin');
        $this->actingAs($plain)->patchJson('/api/v1/admin/billing-settings', ['featured_week_price' => 1])->assertForbidden();

        // Without a price of an admin (owner 2026-12-26).
        PlatformSetting::where('setting_key', FeaturedWeekService::PRICE_KEY)->delete();
        $this->assertSame('99.00', FeaturedWeekService::price());
    }

    private function setting(string $key, mixed $value): void
    {
        PlatformSetting::query()->firstOrNew(['setting_key' => $key])->forceFill(['value' => $value, 'value_type' => is_int($value) ? 'integer' : 'decimal'])->save();
    }

    private function pro(Supplier $supplier): Supplier
    {
        app(SubscriptionService::class)->grant($supplier, SubscriptionPlan::where('code', 'pro')->sole(), $this->admin, 60, 'Test plan');

        return $supplier;
    }

    /** Another public business on Pro, with its own owner unless one is given. */
    private function buyer(?User $owner = null): Supplier
    {
        $supplier = $this->pro($this->publicSupplier());
        $owner ? $supplier->members()->attach($owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]) : $this->memberOf($supplier)->assignRole('supplier');

        return $supplier;
    }

    private function seedTown(string $name, string $slug, LocationType $type = LocationType::City, ?Location $province = null): Location
    {
        $town = (new Location)->forceFill(['name' => $name, 'slug' => $slug, 'type' => $type, 'is_active' => true,
            'psgc_code' => (string) (9930000000 + Location::count()), 'province_id' => $province?->id, 'parent_id' => $province?->id]);
        $town->save();

        return $town;
    }

    private function weekBody(array $overrides = []): array
    {
        return ['category' => 'photography', 'location' => 'kabankalan-city', 'starts_on' => self::MONDAY, 'method' => 'gcash_manual',
            'payer_reference' => 'REF-WEEK-1', 'receipt' => UploadedFile::fake()->image('receipt.png', 60, 120), 'idempotency_key' => (string) Str::uuid(), ...$overrides];
    }

    private function book(array $overrides = []): TestResponse
    {
        return $this->bookFor($this->supplier, $overrides, $this->owner);
    }

    private function bookFor(Supplier $supplier, array $overrides = [], ?User $owner = null): TestResponse
    {
        $this->withoutMiddleware(ThrottleRequests::class);

        return $this->actingAs($owner ?? $supplier->members()->firstOrFail())->postJson("/api/v1/supplier/businesses/{$supplier->ulid}/featured-weeks", $this->weekBody($overrides));
    }

    private function booked(string $startsOn = self::MONDAY): string
    {
        return $this->bookedFor($this->supplier, 'kabankalan-city', $startsOn);
    }

    private function bookedFor(Supplier $supplier, string $town, string $startsOn = self::MONDAY): string
    {
        $id = $this->bookFor($supplier, ['location' => $town, 'starts_on' => $startsOn])->assertCreated()->json('data.id');
        $this->confirm($id)->assertOk()->assertJsonPath('data.week.state', 'booked');

        return $id;
    }

    private function confirm(string $id): TestResponse
    {
        return $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$id}/confirm");
    }

    private function refund(string $id, string $amount, array $extra = []): TestResponse
    {
        return $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$id}/refund", ['amount' => $amount, 'reason' => 'Asked for it', 'idempotency_key' => (string) Str::uuid(), ...$extra]);
    }

    private function move(string $startsOn): TestResponse
    {
        return $this->actingAs($this->owner)->patchJson($this->url("featured-weeks/{$this->placement()->ulid}"), ['starts_on' => $startsOn]);
    }

    private function placement(): FeaturedPlacement
    {
        return FeaturedPlacement::query()->where('supplier_id', $this->supplier->id)->latest('id')->firstOrFail();
    }

    /** The first call books it; later calls read it. */
    private function week(): array
    {
        if (FeaturedPlacement::doesntExist()) {
            $this->book()->assertCreated();
        }

        return $this->actingAs($this->owner)->getJson($this->url('featured-weeks'))->assertOk()->json('data.weeks.0');
    }

    private function adminWeek(string $id): array
    {
        return collect($this->actingAs($this->admin)->getJson('/api/v1/admin/payments?status=all')->assertOk()->json('data'))->firstWhere('id', $id)['week'];
    }

    private function choices(): array
    {
        return $this->actingAs($this->owner)->getJson($this->url('featured-weeks/options?category=photography&location=kabankalan-city'))->assertOk()->json('data');
    }

    /** @return list<string> */
    private function featured(string $search = 'category=photography&location=kabankalan-city'): array
    {
        return $this->getJson("/api/v1/featured?{$search}")->assertOk()->json('data.*.supplier.slug');
    }

    private function nextMonday(): string
    {
        return now('Asia/Manila')->startOfDay()->next('Monday')->toDateString();
    }
}
