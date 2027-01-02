<?php

namespace Tests\Feature\Api;

use App\Jobs\ApplyPlanPhotoCaps;
use App\Models\AuditLog;
use App\Models\PaymentTransaction;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\SupplierSubscription;
use App\Models\User;
use App\Services\Billing\SubscriptionService;
use App\Services\Entitlements\EntitlementService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\BillingFixtures;
use Tests\TestCase;

/** WP-4.7 Fair billing: two plans, no lost days, refunds that take time back (owner 2026-12-25). */
class FairBillingApiTest extends TestCase
{
    use BillingFixtures, RefreshDatabase;

    private const PRO = [
        'analytics.level' => 'advanced', 'catalog.max_photos' => '60', 'featured.eligible' => 'true', 'leads.matching' => 'true',
        'portfolio.max_photos' => '60', 'promo.premium_templates' => 'true',
        'quotations.branded' => 'true', 'replies.saved' => 'true', 'service_areas.max' => 'unlimited', 'team.max_members' => '5',
    ];

    private const OLD_PRO = [
        'analytics.level' => 'standard', 'catalog.max_photos' => '30', 'featured.eligible' => 'false',
        'portfolio.max_photos' => '30', 'service_areas.max' => '10', 'team.max_members' => '2',
    ];

    public function test_the_migration_moves_an_existing_install_to_two_plans(): void
    {
        $this->oldInstall();
        app(SubscriptionService::class)->grant($this->supplier, SubscriptionPlan::where('code', 'premium')->sole(), $this->admin, 30, 'Launch partner');
        $before = $this->limits('premium');
        Queue::fake();

        $this->migration()->up();

        $pro = SubscriptionPlan::where('code', 'pro')->sole();
        $this->assertSame(['399.00', '3990.00', true, true], [$pro->price_monthly, $pro->price_annual, $pro->is_active, $pro->is_public]);
        $this->assertSame(self::PRO, $this->limits('pro'));
        $premium = SubscriptionPlan::where('code', 'premium')->sole();
        $this->assertSame([false, false], [$premium->is_active, $premium->is_public]);
        $this->assertSame($before, $this->limits('premium'));
        $this->assertSame('active', SupplierSubscription::sole()->status->value);
        Queue::assertPushed(ApplyPlanPhotoCaps::class, fn ($job) => $job->planId === $pro->id);
        Queue::assertPushedTimes(ApplyPlanPhotoCaps::class, 1);

        $this->migration()->down();
        $this->assertSame(['199.00', '1990.00'], [$pro->fresh()->price_monthly, $pro->fresh()->price_annual]);
        $this->assertSame(self::OLD_PRO, array_intersect_key($this->limits('pro'), self::OLD_PRO));
        $this->assertSame([true, false], [$premium->fresh()->is_active, $premium->fresh()->is_public]);
    }

    public function test_the_migration_keeps_values_the_owner_changed(): void
    {
        $this->oldInstall();
        SubscriptionPlan::where('code', 'pro')->update(['price_monthly' => 249]);
        $this->setLimit('portfolio.max_photos', '45');

        $this->migration()->up();

        $pro = SubscriptionPlan::where('code', 'pro')->sole();
        $this->assertSame(['249.00', '3990.00'], [$pro->price_monthly, $pro->price_annual]);
        $this->assertSame(array_replace(self::PRO, ['portfolio.max_photos' => '45']), $this->limits('pro'));
    }

    public function test_a_business_on_premium_keeps_it_until_its_end(): void
    {
        $this->oldInstall();
        app(SubscriptionService::class)->grant($this->supplier, SubscriptionPlan::where('code', 'premium')->sole(), $this->admin, 30, 'Launch partner');

        $this->migration()->up();

        $this->assertSame('premium', (new EntitlementService)->planFor($this->supplier)->code);
        $plans = collect($this->actingAs($this->owner)->getJson($this->url('billing'))->assertOk()->json('data.plans'));
        $this->assertSame(['free', 'pro', 'premium'], $plans->pluck('code')->all());
        $this->assertSame([true, false], [$plans[2]['is_current'], $plans[2]['offered']]);
        $this->travel(31)->days();
        app(SubscriptionService::class)->advance();
        $this->assertSame('free', (new EntitlementService)->planFor($this->supplier)->code);
        $this->assertSame(['free', 'pro'], collect($this->actingAs($this->owner)->getJson($this->url('billing'))->json('data.plans'))->pluck('code')->all());
    }

    public function test_a_paying_supplier_keeps_the_old_price_at_renewal(): void
    {
        $this->oldInstall();
        $this->confirmed('pro');

        $this->migration()->up();

        $this->travel(20)->days();
        $renewal = $this->confirmed('pro');
        $this->assertSame('199.00', SubscriptionPayment::where('ulid', $renewal)->sole()->amount);
        $this->assertSame('199.00', SupplierSubscription::sole()->price_amount);
    }

    public function test_changing_from_monthly_to_yearly_keeps_the_days_left(): void
    {
        $this->travelTo('2029-04-01');
        $this->confirmed('pro');                                    // to May 1
        $this->travelTo('2029-04-11');
        $id = $this->confirmed('pro', ['billing_interval' => 'annual']);
        $now = SupplierSubscription::query()->current()->sole();
        $this->assertSame(['2030-05-01', '2990.00', 'annual'], [$now->current_period_end->toDateString(), $now->price_amount, $now->billing_interval->value]);
        $payment = SubscriptionPayment::where('ulid', $id)->sole();
        $this->assertSame(['2029-05-01', '2030-05-01'], [$payment->period_start->toDateString(), $payment->period_end->toDateString()]);
    }

    public function test_paying_during_a_given_plan_adds_the_time_after_it(): void
    {
        $this->travelTo('2029-04-01');
        app(SubscriptionService::class)->grant($this->supplier, $this->secondPlan(), $this->admin, 30, 'Launch partner'); // to May 1
        $this->travelTo('2029-04-11');
        $this->confirmed('pro');

        $this->assertSame('pro', (new EntitlementService)->planFor($this->supplier)->code);
        $now = SupplierSubscription::query()->current()->sole();
        $this->assertSame(['active', '2029-04-11', '2029-06-01', false], [$now->status->value, $now->current_period_start->toDateString(), $now->current_period_end->toDateString(), $now->isGranted()]);

        // A paid plan now, so it ends with grace.
        $this->travelTo('2029-06-01 00:01');
        app(SubscriptionService::class)->advance();
        $this->assertSame(['past_due', '2029-06-08'], [$now->fresh()->status->value, $now->fresh()->grace_ends_at->toDateString()]);
    }

    public function test_a_change_confirmed_after_the_time_ran_out_runs_in_full_from_then(): void
    {
        $this->travelTo('2029-04-01');
        $this->confirmed('pro');
        $this->travelTo('2029-04-30');
        $id = $this->checkout('pro', ['billing_interval' => 'annual'])->assertCreated()->json('data.id');
        $this->travelTo('2029-05-20');
        app(SubscriptionService::class)->advance();
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$id}/confirm")->assertOk()
            ->assertJsonPath('data.period_start', '2029-05-20')->assertJsonPath('data.period_end', '2030-05-20');

        $this->assertSame('2030-05-20', SupplierSubscription::query()->current()->sole()->current_period_end->toDateString());
    }

    public function test_confirming_a_change_twice_adds_the_time_once(): void
    {
        $this->travelTo('2029-04-01');
        $this->confirmed('pro');
        $id = $this->confirmed('pro', ['billing_interval' => 'annual']);
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$id}/confirm")->assertOk();

        $this->assertSame('2030-05-01', SupplierSubscription::query()->current()->sole()->current_period_end->toDateString());
        $this->assertSame(1, SubscriptionPayment::where('ulid', $id)->sole()->transactions()->count());
    }

    public function test_the_notice_names_the_new_end(): void
    {
        $this->travelTo('2029-04-01');
        $this->confirmed('pro');
        $this->travelTo('2029-04-11');
        $this->confirmed('pro', ['billing_interval' => 'annual']);

        $this->assertContains(['Payment confirmed', 'Your Pro plan is active until May 1, 2030.'],
            $this->owner->notifications()->get()->map(fn ($notice) => [$notice->data['title'], $notice->data['body']])->all());
    }

    public function test_a_slow_confirmation_does_not_leave_grace_days_after_a_full_refund(): void
    {
        $this->travelTo('2029-04-01');
        SupplierSubscription::saved(fn () => $this->travel(1)->seconds()); // the clock moves on between the two writes
        $id = $this->confirmed('pro');
        SupplierSubscription::flushEventListeners();
        $this->travelTo('2029-04-03');
        $this->refund($id, '299.00', true)->assertOk();

        $this->assertSame('expired', SupplierSubscription::sole()->status->value);
    }

    public function test_a_full_refund_can_end_the_plan(): void
    {
        $this->travelTo('2029-04-01');
        collect(range(0, 13))->each(fn ($i) => $this->publicPhoto($this->supplier, ['sort_order' => $i]));
        $id = $this->confirmed('pro');
        $this->travelTo('2029-04-11');
        $this->assertSame('2029-04-01', substr($this->takeBackEndsAt($id), 0, 10));

        $this->refund($id, '299.00', true)->assertOk()->assertJsonPath('data.status', 'refunded')->assertJsonPath('data.take_back_ends_at', null);

        $this->assertSame('expired', SupplierSubscription::sole()->status->value);
        $this->assertSame('free', (new EntitlementService)->planFor($this->supplier)->code);
        $this->assertSame(12, $this->supplier->portfolioItems()->where('visibility', 'visible')->count());
        $this->assertSame(['foreventsPh recorded a refund of ₱299. Your plan has ended. Reason: Supplier asked'], $this->refundNotices());
        $this->assertSame(0, $this->owner->notifications()->get()->where('data.type', 'subscription_ended')->count());
        $this->assertNotNull(AuditLog::where('action', 'payment.refunded')->sole()->changes['ends_at']);
        $this->assertSame('Supplier asked', AuditLog::where('action', 'subscription.ended')->sole()->reason);
    }

    public function test_a_refund_of_a_renewal_paid_ahead_takes_back_only_that_time(): void
    {
        $this->travelTo('2029-04-01 09:30');
        $this->confirmed('pro');
        $this->travelTo('2029-04-11');
        $id = $this->confirmed('pro');
        $this->assertSame('2029-05-01T09:30:00+00:00', $this->takeBackEndsAt($id));

        $this->refund($id, '299', true)->assertOk();

        $plan = SupplierSubscription::sole();
        $this->assertSame(['active', '2029-05-01 09:30:00'], [$plan->status->value, $plan->current_period_end->toDateTimeString()]);
        $this->assertSame(['foreventsPh recorded a refund of ₱299. Your plan now ends on May 1, 2029. Reason: Supplier asked'], $this->refundNotices());
    }

    public function test_a_refund_of_a_renewal_paid_in_the_grace_days_gives_those_days_back(): void
    {
        $this->travelTo('2029-04-01 09:30');
        $this->confirmed('pro');
        $this->travelTo('2029-05-03');
        app(SubscriptionService::class)->advance();
        $id = $this->confirmed('pro');
        $this->assertSame('2029-05-08T09:30:00+00:00', $this->takeBackEndsAt($id));

        $this->refund($id, '299', true)->assertOk();

        $plan = SupplierSubscription::sole();
        $this->assertSame(['past_due', '2029-05-01 09:30:00', '2029-05-08 09:30:00'], [$plan->status->value, $plan->current_period_end->toDateTimeString(), $plan->grace_ends_at?->toDateTimeString()]);
        $this->assertSame('pro', (new EntitlementService)->planFor($this->supplier)->code);
        $this->assertSame(['foreventsPh recorded a refund of ₱299. Your plan now ends on May 8, 2029. Reason: Supplier asked'], $this->refundNotices());

        $this->travelTo('2029-05-09');
        app(SubscriptionService::class)->advance();
        $this->assertSame('expired', $plan->refresh()->status->value);
    }

    public function test_a_refund_on_the_day_the_grace_started_or_after_it_ended(): void
    {
        $this->travelTo('2029-04-01 09:30');
        $this->confirmed('pro');
        $this->travelTo('2029-05-01 11:00');
        $id = $this->confirmed('pro');
        $this->assertSame('2029-05-08T09:30:00+00:00', $this->takeBackEndsAt($id));

        $this->travelTo('2029-05-10');
        $this->refund($id, '299', true)->assertOk();
        $this->assertSame('expired', SupplierSubscription::sole()->status->value);
    }

    public function test_a_refund_gives_no_grace_days_when_the_supplier_cancelled(): void
    {
        $this->travelTo('2029-04-01 09:30');
        $this->confirmed('pro');
        $this->travelTo('2029-05-03');
        $id = $this->confirmed('pro');
        SupplierSubscription::sole()->forceFill(['cancel_at_period_end' => true])->save();

        $this->refund($id, '299', true)->assertOk();
        $this->assertSame('expired', SupplierSubscription::sole()->status->value);
    }

    public function test_a_refund_leaves_the_days_given_before_the_payment(): void
    {
        $this->travelTo('2029-04-01');
        app(SubscriptionService::class)->grant($this->supplier, $this->secondPlan(), $this->admin, 30, 'Launch partner');
        $this->travelTo('2029-04-11');
        $id = $this->confirmed('pro');

        $this->refund($id, '299', true)->assertOk();

        $plan = SupplierSubscription::query()->current()->sole();
        $this->assertSame(['active', '2029-05-01'], [$plan->status->value, $plan->current_period_end->toDateString()]);
    }

    public function test_time_is_not_taken_back_for_an_older_payment(): void
    {
        $this->travelTo('2029-04-01');
        $first = $this->confirmed('pro');
        $this->travelTo('2029-04-11');
        $second = $this->confirmed('pro');

        $this->assertNull($this->takeBackEndsAt($first));
        $this->refund($first, '299', true)->assertUnprocessable()->assertJsonValidationErrors('take_back', 'error.details');

        // An extension by an admin follows the second payment.
        app(SubscriptionService::class)->extend(SupplierSubscription::sole(), $this->admin, 10, 'Site outage');
        $this->assertNull($this->takeBackEndsAt($second));
        $this->refund($second, '299', true)->assertUnprocessable()->assertJsonValidationErrors('take_back', 'error.details');

        $this->assertSame('2029-06-11', SupplierSubscription::sole()->current_period_end->toDateString());
        $this->assertSame(0, PaymentTransaction::where('transaction_type', 'refund')->count());
        $this->assertSame([], $this->refundNotices());
    }

    public function test_a_partial_refund_takes_no_time_back(): void
    {
        $id = $this->confirmed('pro');
        $this->refund($id, '100', true)->assertUnprocessable()->assertJsonValidationErrors('take_back', 'error.details');
        $this->assertSame(0, PaymentTransaction::where('transaction_type', 'refund')->count());

        $this->refund($id, '100')->assertOk()->assertJsonPath('data.status', 'partially_refunded');
        $this->assertSame('active', SupplierSubscription::sole()->status->value);
        $this->refund($id, '199', true)->assertOk()->assertJsonPath('data.status', 'refunded');
        $this->assertSame('expired', SupplierSubscription::sole()->status->value);
    }

    public function test_a_refund_after_the_plan_ended_is_still_recorded(): void
    {
        $id = $this->confirmed('pro');
        app(SubscriptionService::class)->end(SupplierSubscription::sole(), $this->admin, 'Test');

        $this->assertNull($this->takeBackEndsAt($id));
        $this->refund($id, '299')->assertOk()->assertJsonPath('data.status', 'refunded');
    }

    public function test_the_same_refund_sent_twice_takes_the_time_once(): void
    {
        $this->travelTo('2029-04-01');
        $this->confirmed('pro');
        $id = $this->confirmed('pro');

        $this->refund($id, '299', true, 'refund-key-000001')->assertOk();
        $this->refund($id, '299', true, 'refund-key-000001')->assertOk();

        $this->assertSame('2029-05-01', SupplierSubscription::sole()->current_period_end->toDateString());
        $this->assertSame(1, PaymentTransaction::where('transaction_type', 'refund')->count());
        $this->assertCount(1, $this->refundNotices());
    }

    public function test_income_counts_in_manila_months(): void
    {
        $this->travelTo('2029-04-30 16:30'); // 1 May, 00:30 in Manila
        $id = $this->confirmed('pro');
        $this->confirmed('pro');
        $this->travelTo('2029-06-10');
        $this->refund($id, '299')->assertOk();

        $this->actingAs($this->owner)->getJson('/api/v1/admin/payments/summary')->assertForbidden();
        $plain = User::factory()->create();
        $plain->assignRole('admin');
        $months = $this->actingAs($plain)->getJson('/api/v1/admin/payments/summary')->assertOk()->json('data');

        $this->assertSame([
            ['month' => '2029-06', 'paid' => '0.00', 'refunded' => '299.00', 'total' => '-299.00', 'featured' => '0.00'],
            ['month' => '2029-05', 'paid' => '598.00', 'refunded' => '0.00', 'total' => '598.00', 'featured' => '0.00'],
            ['month' => '2029-04', 'paid' => '0.00', 'refunded' => '0.00', 'total' => '0.00', 'featured' => '0.00'],
        ], array_slice($months, 0, 3));
        $this->assertCount(12, $months);
        $this->assertSame('2028-07', $months[11]['month']);
    }

    private function refund(string $payment, string $amount, ?bool $takeBack = null, ?string $key = null): TestResponse
    {
        return $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$payment}/refund",
            ['amount' => $amount, 'reason' => 'Supplier asked', 'idempotency_key' => $key ?? (string) Str::uuid()] + ($takeBack === null ? [] : ['take_back' => $takeBack]));
    }

    private function takeBackEndsAt(string $payment): ?string
    {
        $row = collect($this->actingAs($this->admin)->getJson('/api/v1/admin/payments?status=all')->assertOk()->json('data'))->firstWhere('id', $payment);
        $this->assertArrayHasKey('take_back_ends_at', $row);

        return $row['take_back_ends_at'];
    }

    /** @return array<int, string> */
    private function refundNotices(): array
    {
        return $this->owner->notifications()->get()->where('data.type', 'payment_refunded')->pluck('data.body')->values()->all();
    }

    private function migration(): Migration
    {
        return require database_path('migrations/2026_12_27_100000_make_pro_the_only_paid_plan.php');
    }

    /** The two paid plans as they were before WP-4.7. */
    private function oldInstall(): void
    {
        $this->secondPlan(photos: 60);
        SubscriptionPlan::where('code', 'pro')->update(['price_monthly' => 199, 'price_annual' => 1990]);
        foreach (self::OLD_PRO as $key => $value) {
            $this->setLimit($key, $value);
        }
    }

    private function setLimit(string $feature, string $value): void
    {
        SubscriptionPlan::where('code', 'pro')->sole()->limits()->whereRelation('feature', 'feature_key', $feature)->update(['value' => $value]);
    }

    /** @return array<string, string> */
    private function limits(string $plan): array
    {
        return SubscriptionPlan::where('code', $plan)->sole()->limits()->with('feature')->get()->mapWithKeys(fn ($l) => [$l->feature->feature_key => $l->value])->sortKeys()->all();
    }
}
