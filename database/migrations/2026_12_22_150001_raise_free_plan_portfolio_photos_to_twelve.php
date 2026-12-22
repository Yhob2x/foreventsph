<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Owner decision 2026-12-22 (AUD-2): the default Free plan allows 12 portfolio items instead of 6.
 * Only the untouched seed value changes; a value an admin set is kept.
 */
return new class extends Migration
{
    public function up(): void
    {
        $this->swap('6', '12');
    }

    public function down(): void
    {
        $this->swap('12', '6');
    }

    private function swap(string $from, string $to): void
    {
        $feature = DB::table('subscription_features')->where('feature_key', 'portfolio.max_photos')->value('id');
        $plan = DB::table('subscription_plans')->where('is_default', true)->value('id');
        if ($feature === null || $plan === null) {
            return;
        }
        DB::table('subscription_limits')
            ->where('subscription_plan_id', $plan)->where('subscription_feature_id', $feature)->where('value', $from)
            ->update(['value' => $to, 'updated_at' => now()]);
    }
};
