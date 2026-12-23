<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\InquiryOutcome;
use App\Enums\InquiryStatus;
use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Services\Analytics\ResponseRate;
use App\Services\Entitlements\EntitlementService;
use App\Support\LocalDate;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Supplier dashboard numbers (WP-2.8, R-3): totals for the period and the one before it. Profile
 * views, photo views and Messenger opens come from supplier_daily_stats; saves and appreciations
 * are current totals; inquiries are counted live by status; since WP-3.5 lead and proposal events too, plus the
 * nightly response rate once its sample is large enough. Counts only, no personal data (BR-278).
 */
class StatsController extends Controller
{
    /** Period lengths per analytics level (P4-6); daily rollups are kept 13 months (AUD-4). */
    public const DAYS = ['basic' => [30], 'standard' => [30, 90], 'advanced' => [30, 90, 365]];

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

        // Periods are whole Manila days ending today (timestamps compared in UTC): current = [today - days + 1, today], previous = the days before.
        $today = LocalDate::now()->startOfDay();
        $start = $today->copy()->subDays($days - 1);
        $previousStart = $start->copy()->subDays($days);

        return response()->json(['data' => [
            'days' => $days,
            'current' => $this->period($supplier, $start, $today),
            'previous' => $this->period($supplier, $previousStart, $start->copy()->subDay()),
            'saves' => $supplier->favoritedBy()->count(),
            'appreciations' => (int) $supplier->portfolioItems()->sum('appreciations_count'),
            // Refreshed nightly by suppliers:refresh-views; null until the sample reaches the minimum (BR-275).
            'response_rate' => $supplier->response_rate === null ? null : [
                'rate' => round((float) $supplier->response_rate, 4),
                'sample' => (int) $supplier->response_sample,
                'days' => ResponseRate::WINDOW_DAYS,
            ],
        ]]);
    }

    /** @return array{profile_views: int, photo_views: int, contact_clicks: int, inquiries: array<string, int>, leads: array<string, int>} */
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
            ->whereBetween('created_at', [$from->copy()->startOfDay()->utc(), $to->copy()->endOfDay()->utc()])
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
            'leads' => $this->leads($supplier, [$from->copy()->startOfDay()->utc(), $to->copy()->endOfDay()->utc()]),
        ];
    }

    /**
     * Lead and proposal events in the period (WP-3.5), each counted on its own date: a lead received last month
     * and viewed this month counts as viewed this month.
     *
     * @param  array{0: Carbon, 1: Carbon}  $between
     * @return array<string, int>
     */
    private function leads(Supplier $supplier, array $between): array
    {
        $leads = fn (string $column) => DB::table('lead_distributions')->where('supplier_id', $supplier->id)->whereBetween($column, $between)->count();
        $proposals = fn (string $column) => DB::table('supplier_proposals')->where('supplier_id', $supplier->id)
            ->whereNull('deleted_at')->whereBetween($column, $between)->count();

        return [
            'received' => $leads('distributed_at'),
            'viewed' => $leads('viewed_at'),
            'declined' => $leads('declined_at'),
            'proposals_sent' => $proposals('sent_at'),
            'proposals_accepted' => $proposals('accepted_at'),
            'contact_shares' => $leads('contact_shared_at'),
        ];
    }
}
