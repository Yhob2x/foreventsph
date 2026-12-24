<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Direct inquiries are open on every plan (BR-110, BR-235), so they are not a plan feature: the switch in the plan
 * editor never did anything (O-13).
 */
return new class extends Migration
{
    private const KEY = 'inquiries.direct';

    public function up(): void
    {
        $feature = DB::table('subscription_features')->where('feature_key', self::KEY)->value('id');
        DB::table('subscription_limits')->where('subscription_feature_id', $feature)->delete();
        DB::table('subscription_features')->where('id', $feature)->delete();
    }

    public function down(): void
    {
        if (DB::table('subscription_features')->doesntExist()) {
            return;
        }
        $now = ['created_at' => now(), 'updated_at' => now()];
        $feature = DB::table('subscription_features')->insertGetId(['feature_key' => self::KEY, 'name' => 'Direct inquiries', 'value_type' => 'boolean', 'sort_order' => 50, ...$now]);
        foreach (DB::table('subscription_plans')->pluck('id') as $plan) {
            DB::table('subscription_limits')->insert(['subscription_plan_id' => $plan, 'subscription_feature_id' => $feature, 'value' => 'true', ...$now]);
        }
    }
};
