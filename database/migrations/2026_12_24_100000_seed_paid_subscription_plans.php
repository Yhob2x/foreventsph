<?php

use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * WP-4.1 (owner decision 2026-12-23: gate waived, blueprint seeds): Pro and Premium with the §10.2 values.
 * They start not offered (is_public = 0) until an admin turns them on. Existing plans are never touched.
 */
return new class extends Migration
{
    public function up(): void
    {
        $features = DB::table('subscription_features')->pluck('id', 'feature_key');
        if ($features->isEmpty()) {
            return; // A fresh database gets them from the seeder.
        }
        foreach (SubscriptionCatalogueSeeder::PAID_PLANS as $plan) {
            if (DB::table('subscription_plans')->where('code', $plan['code'])->exists()) {
                continue;
            }
            $id = DB::table('subscription_plans')->insertGetId([
                'code' => $plan['code'], 'name' => $plan['name'], 'price_monthly' => $plan['price_monthly'],
                'is_default' => false, 'is_active' => true, 'is_public' => false, 'sort_order' => $plan['sort_order'],
                'created_at' => now(), 'updated_at' => now(),
            ]);
            foreach ($plan['limits'] as $key => $value) {
                if (isset($features[$key])) {
                    DB::table('subscription_limits')->insert([
                        'subscription_plan_id' => $id, 'subscription_feature_id' => $features[$key], 'value' => $value,
                        'created_at' => now(), 'updated_at' => now(),
                    ]);
                }
            }
        }
    }

    public function down(): void
    {
        // Only plans nobody ever subscribed to can go; otherwise the RESTRICT keys keep them.
        foreach (SubscriptionCatalogueSeeder::PAID_PLANS as $plan) {
            $id = DB::table('subscription_plans')->where('code', $plan['code'])->value('id');
            if ($id !== null && (! DB::getSchemaBuilder()->hasTable('supplier_subscriptions') || ! DB::table('supplier_subscriptions')->where('subscription_plan_id', $id)->exists())) {
                DB::table('subscription_plans')->where('id', $id)->delete();
            }
        }
    }
};
