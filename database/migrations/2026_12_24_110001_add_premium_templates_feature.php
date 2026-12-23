<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** WP-2.15: the plan feature for premium promo templates, off on every existing plan until an admin turns it on. */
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
        foreach (DB::table('subscription_plans')->pluck('id') as $plan) {
            DB::table('subscription_limits')->insertOrIgnore(['subscription_plan_id' => $plan, 'subscription_feature_id' => $feature, 'value' => 'false', ...$now]);
        }
    }

    public function down(): void
    {
        $feature = DB::table('subscription_features')->where('feature_key', self::KEY)->value('id');
        DB::table('subscription_limits')->where('subscription_feature_id', $feature)->delete();
        DB::table('subscription_features')->where('id', $feature)->delete();
    }
};
