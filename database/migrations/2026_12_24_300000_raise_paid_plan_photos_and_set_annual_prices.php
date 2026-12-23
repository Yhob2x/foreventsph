<?php

use App\Jobs\ApplyPlanPhotoCaps;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Owner decision 2026-12-24: portfolio photos Pro 30 and Premium 60 (Free stays 12), annual prices Pro ₱1,990 and
 * Premium ₱3,990. Only untouched seed values change; a value an admin set is kept.
 */
return new class extends Migration
{
    private const PLANS = [
        // code => [old photos, new photos, new annual price]
        'pro' => ['12', '30', 1990],
        'premium' => ['20', '60', 3990],
    ];

    public function up(): void
    {
        foreach (self::PLANS as $code => [$oldPhotos, $newPhotos, $annual]) {
            $this->apply($code, $oldPhotos, $newPhotos, null, $annual);
        }
    }

    public function down(): void
    {
        foreach (self::PLANS as $code => [$oldPhotos, $newPhotos, $annual]) {
            $this->apply($code, $newPhotos, $oldPhotos, $annual, null);
        }
    }

    private function apply(string $code, string $photosFrom, string $photosTo, ?int $annualFrom, ?int $annualTo): void
    {
        $plan = DB::table('subscription_plans')->where('code', $code)->value('id');
        if ($plan === null) {
            return; // A fresh database gets the new values from the seeder.
        }

        $annual = DB::table('subscription_plans')->where('id', $plan);
        $annualFrom === null ? $annual->whereNull('price_annual') : $annual->where('price_annual', $annualFrom);
        $annual->update(['price_annual' => $annualTo, 'updated_at' => now()]);

        $feature = DB::table('subscription_features')->where('feature_key', 'portfolio.max_photos')->value('id');
        $changed = $feature === null ? 0 : DB::table('subscription_limits')
            ->where('subscription_plan_id', $plan)->where('subscription_feature_id', $feature)->where('value', $photosFrom)
            ->update(['value' => $photosTo, 'updated_at' => now()]);
        if ($changed > 0) {
            // Same as an admin edit: photos hidden by the old limit come back (or are hidden again on rollback).
            ApplyPlanPhotoCaps::dispatch($plan);
        }
    }
};
