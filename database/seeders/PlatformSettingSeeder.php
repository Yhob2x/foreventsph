<?php

namespace Database\Seeders;

use App\Models\PlatformSetting;
use Illuminate\Database\Seeder;

/**
 * Default operational parameters (MASTER_BLUEPRINT §8.4, §10.4; docs/API_DOCUMENTATION.md
 * rate limits). Values are proposals pending OD-15/OD-21. Existing values are never overwritten.
 */
class PlatformSettingSeeder extends Seeder
{
    public const SETTINGS = [
        ['lead_max_suppliers_per_category', 5, 'integer', 'Maximum suppliers that receive one event request per requested category (§8.4)'],
        ['lead_budget_tolerance', 1.20, 'decimal', 'Budget tolerance factor used by matching (§8.3)'],
        ['matching_require_verified', true, 'boolean', 'Only verified suppliers receive matched leads'],
        ['subscription_grace_days', 7, 'integer', 'Grace period after a failed payment (§10.4)'],
        ['inquiry_rate_limit_per_hour_per_ip', 5, 'integer', 'Direct inquiries allowed per IP per hour'],
        ['inquiry_rate_limit_per_day_per_contact_supplier', 3, 'integer', 'Direct inquiries allowed per contact per supplier per day'],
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
