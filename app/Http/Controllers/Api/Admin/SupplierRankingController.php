<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Supplier;
use App\Services\Rankings\SupplierRankingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Ranking review for admins (owner request 2026-12-24): spike flags from `rankings:flag-spikes` and businesses left
 * out of rankings after confirmed abuse. Leaving out and restoring need a reason and are audited.
 */
class SupplierRankingController extends Controller
{
    public function index(): JsonResponse
    {
        $flags = AuditLog::query()->where('action', 'ranking.spike_flagged')->where('created_at', '>=', now()->subDays(60))
            ->latest('id')->limit(100)->get();
        $suppliers = Supplier::query()->whereIn('id', $flags->pluck('auditable_id'))->get(['id', 'ulid', 'slug', 'name', 'rankings_excluded_at'])->keyBy('id');

        return response()->json(['data' => [
            'flags' => $flags->filter(fn ($flag) => $suppliers->has($flag->auditable_id))->map(fn ($flag) => [
                'id' => $flag->id,
                'flagged_at' => $flag->created_at?->toIso8601String(),
                'week' => $flag->changes['week'] ?? null,
                'counted_this_week' => $flag->changes['counted_this_week'] ?? null,
                'previous_weekly_average' => $flag->changes['previous_weekly_average'] ?? null,
                'supplier' => self::supplier($suppliers[$flag->auditable_id]),
            ])->values(),
            'excluded' => Supplier::query()->whereNotNull('rankings_excluded_at')->orderByDesc('rankings_excluded_at')
                ->get(['id', 'ulid', 'slug', 'name', 'rankings_excluded_at', 'rankings_exclusion_reason'])
                ->map(fn (Supplier $supplier) => self::supplier($supplier) + ['reason' => $supplier->rankings_exclusion_reason])->values(),
        ]]);
    }

    public function exclude(Request $request, SupplierRankingService $rankings): JsonResponse
    {
        $data = $request->validate(['slug' => ['required', 'string', 'max:191'], 'reason' => ['required', 'string', 'min:5', 'max:500']]);
        $supplier = Supplier::query()->where('slug', $data['slug'])->first()
            ?? abort(response()->json(['error' => ['code' => 'NOT_FOUND', 'message' => 'No business has that profile address.']], 404));
        $rankings->exclude($supplier, $request->user(), true, $data['reason']);

        return $this->index();
    }

    public function restore(Request $request, Supplier $supplier, SupplierRankingService $rankings): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:500']]);
        $rankings->exclude($supplier, $request->user(), false, $data['reason']);

        return $this->index();
    }

    /** @return array<string, mixed> */
    private static function supplier(Supplier $supplier): array
    {
        return [
            'id' => $supplier->ulid, 'slug' => $supplier->slug, 'name' => $supplier->name,
            'excluded_at' => $supplier->rankings_excluded_at?->toIso8601String(),
        ];
    }
}
