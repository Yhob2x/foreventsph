<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\SettingValueType;
use App\Http\Controllers\Controller;
use App\Models\PlatformSetting;
use App\Services\EventPlans\EventPlanAnalytics;
use App\Services\EventPlans\PlanRecommendationService;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Admin: event planner numbers, their CSV export, and the recommendation weights (WP-6.1). */
class EventPlanAnalyticsController extends Controller
{
    public function __construct(private readonly EventPlanAnalytics $analytics) {}

    public function show(Request $request): JsonResponse
    {
        [$since, $until, $filters] = $this->period($request);

        return response()->json(['data' => [
            'from' => $since->copy()->setTimezone(LocalDate::TIMEZONE)->toDateString(),
            'to' => $until->copy()->setTimezone(LocalDate::TIMEZONE)->toDateString(),
        ] + $this->analytics->report($since, $until, $filters)]);
    }

    public function csv(Request $request, AuditLogger $audit): StreamedResponse
    {
        [$since, $until, $filters] = $this->period($request);
        $audit->record('event_plan.analytics_exported', $request->user(), changes: ['from' => $since->toDateString(), 'to' => $until->toDateString()] + $filters);

        return response()->streamDownload(function () use ($since, $until, $filters): void {
            $out = fopen('php://output', 'w');
            foreach ($this->analytics->rows($since, $until, $filters) as $row) {
                fputcsv($out, $row, escape: '');
            }
            fclose($out);
        }, 'foreventsph-event-plans-'.LocalDate::today().'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function weights(): JsonResponse
    {
        return response()->json(['data' => PlanRecommendationService::weights()]);
    }

    public function updateWeights(Request $request, AuditLogger $audit): JsonResponse
    {
        $keys = array_keys(PlanRecommendationService::WEIGHTS);
        $data = $request->validate(array_fill_keys($keys, ['required', 'integer', 'min:0', 'max:100']));
        $weights = array_map('intval', array_replace(PlanRecommendationService::WEIGHTS, $data));
        if (array_sum($weights) !== 100) {
            throw ValidationException::withMessages(['category' => 'The points must add up to 100.']);
        }
        DB::transaction(function () use ($request, $audit, $weights): void {
            $before = PlanRecommendationService::weights();
            PlatformSetting::query()->firstOrNew(['setting_key' => PlanRecommendationService::WEIGHTS_KEY])
                ->forceFill(['value' => $weights, 'value_type' => SettingValueType::Json, 'updated_by_user_id' => $request->user()->id])->save();
            if ($before !== $weights) {
                $audit->record('platform_setting.planner_weights_updated', $request->user(), changes: ['before' => $before, 'after' => $weights]);
            }
        });

        return $this->weights();
    }

    /** @return array{Carbon, Carbon, array<string, string>} whole Manila days as UTC instants, and the filters */
    private function period(Request $request): array
    {
        $data = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'event_type' => ['nullable', 'string', 'max:160'],
            'location' => ['nullable', 'string', 'max:160'],
            'category' => ['nullable', 'string', 'max:160'],
            'publication' => ['nullable', Rule::in(['private', 'unlisted', 'public', 'hidden'])],
        ]);
        $to = isset($data['to']) ? Carbon::parse($data['to'], LocalDate::TIMEZONE) : LocalDate::now();
        $from = isset($data['from']) ? Carbon::parse($data['from'], LocalDate::TIMEZONE) : $to->copy()->subDays(29);

        return [$from->startOfDay()->utc(), $to->copy()->endOfDay()->utc(), array_filter(array_intersect_key($data, array_flip(['event_type', 'location', 'category', 'publication'])))];
    }
}
