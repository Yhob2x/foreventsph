<?php

namespace Tests\Feature\Api;

use App\Jobs\ApplyPlanPhotoCaps;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\SupplierSubscription;
use App\Services\Billing\SubscriptionService;
use App\Services\Entitlements\EntitlementService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Tests\Concerns\BillingFixtures;
use Tests\TestCase;

/** WP-4.7 Fair billing: two plans, no lost days, refunds that take time back (owner 2026-12-25). */
class FairBillingApiTest extends TestCase
{
    use BillingFixtures, RefreshDatabase;

    private const PRO = [
        'analytics.level' => 'advanced', 'catalog.max_photos' => '60', 'featured.eligible' => 'true', 'leads.matching' => 'true',
        'portfolio.max_photos' => '60', 'promo.premium_templates' => 'true', 'service_areas.max' => 'unlimited', 'team.max_members' => '5',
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
        $this->assertSame(['2030-05-01', '3990.00', 'annual'], [$now->current_period_end->toDateString(), $now->price_amount, $now->billing_interval->value]);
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
