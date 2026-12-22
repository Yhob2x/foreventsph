<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\SettingValueType;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\UpdateMatchingSettingsRequest;
use App\Models\PlatformSetting;
use App\Services\EventRequests\LeadMatchingService;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/** OD-15 matching limits stored in `platform_settings` (WP-3.1). `settings.manage` only; changes are audited. */
class MatchingSettingsController extends Controller
{
    private const KEYS = [
        'suppliers_per_category' => LeadMatchingService::PER_CATEGORY_KEY,
        'monthly_lead_cap' => LeadMatchingService::MONTHLY_CAP_KEY,
    ];

    public function show(): JsonResponse
    {
        return response()->json(['data' => LeadMatchingService::limits()]);
    }

    public function update(UpdateMatchingSettingsRequest $request, AuditLogger $audit): JsonResponse
    {
        DB::transaction(function () use ($request, $audit): void {
            $before = LeadMatchingService::limits();
            foreach (self::KEYS as $field => $key) {
                $setting = PlatformSetting::query()->firstOrNew(['setting_key' => $key]);
                $setting->forceFill(['value' => (int) $request->validated($field), 'value_type' => SettingValueType::Integer, 'updated_by_user_id' => $request->user()->id])->save();
            }
            $changes = collect(self::KEYS)->keys()
                ->filter(fn (string $field) => $before[$field] !== (int) $request->validated($field))
                ->mapWithKeys(fn (string $field) => [$field => ['before' => $before[$field], 'after' => (int) $request->validated($field)]])
                ->all();
            if ($changes !== []) {
                $audit->record('platform_setting.matching_updated', $request->user(), changes: $changes);
            }
        });

        return $this->show();
    }
}
