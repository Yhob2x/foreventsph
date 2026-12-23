<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** WP-2.15: the plan feature for premium promo templates, on for Pro and Premium (owner 2026-12-23), off elsewhere. */
return new class extends Migration
{
    private const KEY = 'promo.premium_templates';

    public function up(): void
    {
        if (DB::table('subscription_features')->doesntExist()) {
            return; // A fresh database gets it from the seeder.
        }
        $now = ['created_at' => now(), 'updated_at' => now()];
        DB::table('subscription_features')->insertOrIgnore(['feature_key' => self::KEY, 'name' => 'Premium promo templates', 'value_type' => 'boolean', 'sort_order' => 70, ...$now]);
        $feature = DB::table('subscription_features')->where('feature_key', self::KEY)->value('id');
        foreach (DB::table('subscription_plans')->pluck('code', 'id') as $plan => $code) {
            DB::table('subscription_limits')->insertOrIgnore(['subscription_plan_id' => $plan, 'subscription_feature_id' => $feature, 'value' => in_array($code, ['pro', 'premium'], true) ? 'true' : 'false', ...$now]);
        }
    }

    public function down(): void
    {
        $feature = DB::table('subscription_features')->where('feature_key', self::KEY)->value('id');
        DB::table('subscription_limits')->where('subscription_feature_id', $feature)->delete();
        DB::table('subscription_features')->where('id', $feature)->delete();
    }
};
