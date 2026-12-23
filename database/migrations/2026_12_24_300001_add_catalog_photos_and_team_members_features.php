<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Plan features from the 2026-12-24 subscription audit: catalog item photos (10/30/60) and team members (1/2/5). */
return new class extends Migration
{
    private const FEATURES = [
        'catalog.max_photos' => ['name' => 'Catalog item photos', 'sort_order' => 80, 'values' => ['pro' => '30', 'premium' => '60', 'default' => '10']],
        'team.max_members' => ['name' => 'Team members', 'sort_order' => 90, 'values' => ['pro' => '2', 'premium' => '5', 'default' => '1']],
    ];

    public function up(): void
    {
        if (DB::table('subscription_features')->doesntExist()) {
            return; // A fresh database gets them from the seeder.
        }
        $now = ['created_at' => now(), 'updated_at' => now()];
        foreach (self::FEATURES as $key => $seed) {
            DB::table('subscription_features')->insertOrIgnore(['feature_key' => $key, 'name' => $seed['name'], 'value_type' => 'integer', 'sort_order' => $seed['sort_order'], ...$now]);
            $feature = DB::table('subscription_features')->where('feature_key', $key)->value('id');
            foreach (DB::table('subscription_plans')->pluck('code', 'id') as $plan => $code) {
                DB::table('subscription_limits')->insertOrIgnore(['subscription_plan_id' => $plan, 'subscription_feature_id' => $feature, 'value' => $seed['values'][$code] ?? $seed['values']['default'], ...$now]);
            }
        }
    }

    public function down(): void
    {
        foreach (array_keys(self::FEATURES) as $key) {
            $feature = DB::table('subscription_features')->where('feature_key', $key)->value('id');
            DB::table('subscription_limits')->where('subscription_feature_id', $feature)->delete();
            DB::table('subscription_features')->where('id', $feature)->delete();
        }
    }
};
