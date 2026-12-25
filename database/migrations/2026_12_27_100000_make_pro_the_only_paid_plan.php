<?php

use App\Jobs\ApplyPlanPhotoCaps;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * WP-4.7 (owner decision 2026-12-25): two plans, Free and Pro at ₱399 a month or ₱3,990 a year. Pro takes the limits
 * of Premium, and Premium leaves the offer: it is kept, and a business on it stays on it until its end date.
 * Only untouched seed values of Pro change; a value an admin set is kept.
 */
return new class extends Migration
{
    private const PRICES = [
        // column => [old, new]
        'price_monthly' => [199, 399],
        'price_annual' => [1990, 3990],
    ];

    private const LIMITS = [
        'portfolio.max_photos' => ['30', '60'],
        'catalog.max_photos' => ['30', '60'],
        'service_areas.max' => ['10', 'unlimited'],
        'analytics.level' => ['standard', 'advanced'],
        'featured.eligible' => ['false', 'true'],
        'team.max_members' => ['2', '5'],
    ];

    public function up(): void
    {
        $this->apply(0, 1);
        DB::table('subscription_plans')->where('code', 'premium')->update(['is_public' => false, 'is_active' => false, 'updated_at' => now()]);
    }

    public function down(): void
    {
        $this->apply(1, 0);
        DB::table('subscription_plans')->where('code', 'premium')->update(['is_active' => true, 'updated_at' => now()]);
    }

    private function apply(int $from, int $to): void
    {
        $plan = DB::table('subscription_plans')->where('code', 'pro')->value('id');
        if ($plan === null) {
            return; // A fresh database gets the new values from the seeder.
        }
        foreach (self::PRICES as $column => $values) {
            DB::table('subscription_plans')->where('id', $plan)->where($column, $values[$from])->update([$column => $values[$to], 'updated_at' => now()]);
        }
        $features = DB::table('subscription_features')->pluck('id', 'feature_key');
        foreach (self::LIMITS as $key => $values) {
            DB::table('subscription_limits')->where('subscription_plan_id', $plan)->where('subscription_feature_id', $features[$key] ?? null)
                ->where('value', $values[$from])->update(['value' => $values[$to], 'updated_at' => now()]);
        }
        // Same as an admin edit: photos and service areas follow the new limits.
        ApplyPlanPhotoCaps::dispatch($plan);
    }
};
