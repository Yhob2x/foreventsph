<?php

namespace Database\Seeders;

use App\Models\PlatformSetting;
use App\Services\Discovery\LandingPages;
use App\Services\EventPlans\PlanRecommendationService;
use Illuminate\Database\Seeder;

/**
 * Default operational parameters (MASTER_BLUEPRINT §8.4, §10.4; docs/API_DOCUMENTATION.md
 * rate limits). OD-15 decided 2026-12-23: 5 suppliers per category, 20 matched leads per supplier per
 * calendar month, both admin-editable (WP-3.1). Other values are proposals (OD-21). Existing values are
 * never overwritten.
 */
class PlatformSettingSeeder extends Seeder
{
    public const SETTINGS = [
        ['lead_max_suppliers_per_category', 5, 'integer', 'Maximum suppliers that receive one event request per requested category (§8.4)'],
        ['lead_monthly_cap_per_supplier', 20, 'integer', 'Maximum matched leads one supplier receives per calendar month (OD-15)'],
        ['lead_budget_tolerance', 1.20, 'decimal', 'Budget tolerance factor used by matching (§8.3)'],
        ['matching_require_verified', true, 'boolean', 'Only verified suppliers receive matched leads'],
        ['subscription_grace_days', 7, 'integer', 'Grace period after a failed payment (§10.4)'],
        ['inquiry_rate_limit_per_hour_per_ip', 30, 'integer', 'Guest inquiries allowed per IP per hour (BR-112); the app reads the constants in SupplierInquiryController'],
        ['inquiry_rate_limit_per_day_per_contact_supplier', 3, 'integer', 'Direct inquiries allowed per contact per supplier per day'],
        [LandingPages::MIN_KEY, 3, 'integer', 'Public businesses a service needs in a town before search engines may index that page (Q-07)'],
        [PlanRecommendationService::WEIGHTS_KEY, PlanRecommendationService::WEIGHTS, 'json', 'Points of the event planner\'s supplier recommendations; they add up to 100 (ADR-0008)'],
    ];

    public function run(): void
    {
        foreach (self::SETTINGS as [$key, $value, $type, $description]) {
            PlatformSetting::firstOrCreate(
                ['setting_key' => $key],
                ['value' => $value, 'value_type' => $type, 'description' => $description, 'is_public' => false],
            );
        }
    }
}
