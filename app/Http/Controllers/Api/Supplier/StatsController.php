<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\InquiryOutcome;
use App\Enums\InquiryStatus;
use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Services\Entitlements\EntitlementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Supplier dashboard numbers (WP-2.8, R-3): totals for the period and the one before it. Profile
 * views, photo views and Messenger opens come from supplier_daily_stats; saves and appreciations
 * are current totals; inquiries are counted live by status. Counts only, no personal data (BR-278).
 */
class StatsController extends Controller
{
    /** Period lengths per analytics level; only `basic` exists before Phase 4. */
    private const DAYS = ['basic' => [30]];

    public function __invoke(Request $request, Supplier $supplier, EntitlementService $entitlements): JsonResponse
    {
        Gate::authorize('view', $supplier);

        $allowed = self::DAYS[$entitlements->value($supplier, 'analytics.level')] ?? [30];
        $data = $request->validate(['days' => ['sometimes', 'integer']]);
        $days = (int) ($data['days'] ?? 30);
        if (! in_array($days, $allowed, true)) {
            throw ValidationException::withMessages([
                'days' => 'Your plan shows the last '.implode(' or ', $allowed).' days.',
            ]);
        }

        // Periods are whole days ending today: current = [today - days + 1, today], previous = the days before.
        $today = Carbon::today();
        $start = $today->copy()->subDays($days - 1);
        $previousStart = $start->copy()->subDays($days);

        return response()->json(['data' => [
            'days' => $days,
            'current' => $this->period($supplier, $start, $today),
            'previous' => $this->period($supplier, $previousStart, $start->copy()->subDay()),
            'saves' => $supplier->favoritedBy()->count(),
            'appreciations' => (int) $supplier->portfolioItems()->sum('appreciations_count'),
        ]]);
    }

    /** @return array{profile_views: int, photo_views: int, contact_clicks: int, inquiries: array<string, int>} */
    private function period(Supplier $supplier, Carbon $from, Carbon $to): array
    {
        $totals = DB::table('supplier_daily_stats')
            ->where('supplier_id', $supplier->id)
            ->whereBetween('stat_date', [$from->toDateString(), $to->toDateString()])
            ->selectRaw('COALESCE(SUM(profile_views), 0) AS profile_views, COALESCE(SUM(photo_views), 0) AS photo_views, COALESCE(SUM(contact_clicks), 0) AS contact_clicks')
            ->first();

        // Spam is excluded like the inbox (is_spam_flagged) and from KPIs (BR-273, outcome spam).
        $byStatus = $supplier->inquiries()
            ->where('is_spam_flagged', false)
            ->where(fn ($q) => $q->whereNull('outcome')->orWhere('outcome', '!=', InquiryOutcome::Spam->value))
            ->whereBetween('created_at', [$from->copy()->startOfDay(), $to->copy()->endOfDay()])
            ->selectRaw('status, COUNT(*) AS total')
            ->groupBy('status')
            ->toBase()
            ->pluck('total', 'status');

        $inquiries = ['total' => 0];
        foreach (InquiryStatus::cases() as $status) {
            $inquiries[$status->value] = (int) ($byStatus[$status->value] ?? 0);
            $inquiries['total'] += $inquiries[$status->value];
        }

        return [
            'profile_views' => (int) $totals->profile_views,
            'photo_views' => (int) $totals->photo_views,
            'contact_clicks' => (int) $totals->contact_clicks,
            'inquiries' => $inquiries,
        ];
    }
}
