<?php

namespace Database\Seeders;

use App\Models\SubscriptionFeature;
use App\Models\SubscriptionLimit;
use App\Models\SubscriptionPlan;
use Illuminate\Database\Seeder;

/**
 * Feature catalogue, the Free plan and (WP-4.1) the paid plans (MASTER_BLUEPRINT §10.1–10.2). Values
 * are seeds; admins own them afterwards.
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
        ['catalog.max_photos', 'Catalog item photos', 'integer', null],
        ['team.max_members', 'Team members', 'integer', null],
    ];

    public const FREE_LIMITS = [
        'portfolio.max_photos' => '12',
        'service_areas.max' => '3',
        'analytics.level' => 'basic',
        'featured.eligible' => 'false',
        'inquiries.direct' => 'true',
        'leads.matching' => 'true',
        'promo.premium_templates' => 'false',
        'catalog.max_photos' => '10',
        'team.max_members' => '1',
    ];

    /**
     * WP-4.1 seeds (§10.2, owner 2026-12-23); photos 12/30/60, annual prices, catalog photos 10/30/60 and team members 1/2/5 owner 2026-12-24. Admins edit them. Not offered until turned on.
     * Both include the premium promo templates (WP-2.15, owner 2026-12-23).
     */
    public const PAID_PLANS = [
        ['code' => 'pro', 'name' => 'Pro', 'price_monthly' => 199, 'price_annual' => 1990, 'sort_order' => 20, 'limits' => [
            'portfolio.max_photos' => '30', 'service_areas.max' => '10', 'analytics.level' => 'standard',
            'featured.eligible' => 'false', 'inquiries.direct' => 'true', 'leads.matching' => 'true', 'promo.premium_templates' => 'true',
            'catalog.max_photos' => '30', 'team.max_members' => '2',
        ]],
        ['code' => 'premium', 'name' => 'Premium', 'price_monthly' => 399, 'price_annual' => 3990, 'sort_order' => 30, 'limits' => [
            'portfolio.max_photos' => '60', 'service_areas.max' => 'unlimited', 'analytics.level' => 'advanced',
            'featured.eligible' => 'true', 'inquiries.direct' => 'true', 'leads.matching' => 'true', 'promo.premium_templates' => 'true',
            'catalog.max_photos' => '60', 'team.max_members' => '5',
        ]],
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

        foreach (self::PAID_PLANS as $seed) {
            $plan = SubscriptionPlan::firstOrCreate(
                ['code' => $seed['code']],
                ['name' => $seed['name'], 'price_monthly' => $seed['price_monthly'], 'price_annual' => $seed['price_annual'], 'is_default' => false, 'is_active' => true, 'is_public' => false, 'sort_order' => $seed['sort_order']],
            );
            foreach ($seed['limits'] as $key => $value) {
                SubscriptionLimit::firstOrCreate(
                    ['subscription_plan_id' => $plan->id, 'subscription_feature_id' => SubscriptionFeature::where('feature_key', $key)->value('id')],
                    ['value' => $value],
                );
            }
        }
    }
}
