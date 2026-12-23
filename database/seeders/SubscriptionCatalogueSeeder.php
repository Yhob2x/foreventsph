<?php

namespace Database\Seeders;

use App\Models\SubscriptionFeature;
use App\Models\SubscriptionLimit;
use App\Models\SubscriptionPlan;
use Illuminate\Database\Seeder;

/**
 * Feature catalogue and the Free plan only (MASTER_BLUEPRINT §10.1–10.2, v2.0.2). Paid plans
 * are seeded in Phase 4 after OD-04/OD-05. Values are seeds; admins own them afterwards.
 */
class SubscriptionCatalogueSeeder extends Seeder
{
    public const FEATURES = [
        ['portfolio.max_photos', 'Portfolio photos', 'integer', null],
        ['service_areas.max', 'Service areas', 'integer', null],
        ['analytics.level', 'Analytics level', 'enum', ['basic', 'standard', 'advanced']],
        ['featured.eligible', 'Eligible for featured placement', 'boolean', null],
        ['inquiries.direct', 'Direct inquiries', 'boolean', null],
        ['leads.matching', 'Matched leads', 'boolean', null],
        ['promo.premium_templates', 'Premium promo templates', 'boolean', null],
    ];

    public const FREE_LIMITS = [
        'portfolio.max_photos' => '12',
        'service_areas.max' => '3',
        'analytics.level' => 'basic',
        'featured.eligible' => 'false',
        'inquiries.direct' => 'true',
        'leads.matching' => 'true',
        'promo.premium_templates' => 'false',
    ];

    public function run(): void
    {
        foreach (self::FEATURES as $i => [$key, $name, $type, $allowed]) {
            SubscriptionFeature::firstOrCreate(
                ['feature_key' => $key],
                ['name' => $name, 'value_type' => $type, 'allowed_values' => $allowed, 'sort_order' => ($i + 1) * 10],
            );
        }

        $free = SubscriptionPlan::firstOrCreate(
            ['code' => 'free'],
            ['name' => 'Free', 'price_monthly' => 0, 'is_default' => true, 'is_active' => true, 'is_public' => true, 'sort_order' => 10],
        );

        foreach (self::FREE_LIMITS as $key => $value) {
            SubscriptionLimit::firstOrCreate(
                [
                    'subscription_plan_id' => $free->id,
                    'subscription_feature_id' => SubscriptionFeature::where('feature_key', $key)->value('id'),
                ],
                ['value' => $value],
            );
        }
    }
}
