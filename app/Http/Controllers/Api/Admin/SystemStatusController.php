<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\SettingValueType;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\PlatformSetting;
use App\Models\SubscriptionPayment;
use App\Models\User;
use App\Services\Suppliers\SupplierVerificationService;
use App\Support\Audit\AuditLogger;
use App\Support\SystemStatus;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

/** What needs an admin although no queue shows it (WP-9.20): stopped background work, refunds asked, unusual ranking jumps. */
class SystemStatusController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->status($request->user())]);
    }

    /** Runs every failed background job again. Jobs that fail again come back to the list. */
    public function retry(Request $request, AuditLogger $audit): JsonResponse
    {
        $count = DB::table('failed_jobs')->count();
        if ($count > 0) {
            Artisan::call('queue:retry', ['id' => ['all']]);
            $audit->record('system.jobs_retried', $request->user(), changes: ['jobs' => $count]);
        }

        return $this->show($request);
    }

    /** Whether a complete first submission goes online without an admin. Off unless a super admin turns it on. */
    public function publication(Request $request, AuditLogger $audit): JsonResponse
    {
        $on = $request->validate(['automatic' => ['required', 'boolean']])['automatic'];
        DB::transaction(function () use ($request, $audit, $on): void {
            $before = (bool) PlatformSetting::valueOf(SupplierVerificationService::AUTO_PUBLISH_KEY, false);
            if ($before === (bool) $on) {
                return;
            }
            PlatformSetting::query()->firstOrNew(['setting_key' => SupplierVerificationService::AUTO_PUBLISH_KEY])
                ->forceFill(['value' => (bool) $on, 'value_type' => SettingValueType::Boolean, 'updated_by_user_id' => $request->user()->id])->save();
            $audit->record('platform_setting.publication_updated', $request->user(), changes: ['automatic' => ['before' => $before, 'after' => (bool) $on]]);
        });

        return $this->show($request);
    }

    /** @return array<string, mixed> */
    private function status(User $admin): array
    {
        $week = now()->subDays(7);

        return [
            'queue' => SystemStatus::queue(),
            'scheduler' => SystemStatus::scheduler(),
            'failed_jobs' => DB::table('failed_jobs')->count(),
            'failed_tasks' => array_keys(SystemStatus::failedTasks()),
            'refunds_asked' => $admin->can('payments.manage') ? SubscriptionPayment::query()->refundAsked()->count() : null,
            'ranking_spikes' => AuditLog::query()->where('action', 'ranking.spike_flagged')->where('created_at', '>=', $week)->count(),
            'publication' => [
                'automatic' => (bool) PlatformSetting::valueOf(SupplierVerificationService::AUTO_PUBLISH_KEY, false),
                'published_by_system_7_days' => AuditLog::query()->where('action', 'supplier.published')->whereNull('actor_user_id')->where('actor_role', 'system')->where('created_at', '>=', $week)->count(),
            ],
        ];
    }
}
