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
