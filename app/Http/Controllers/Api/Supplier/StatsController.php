<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\InquiryOutcome;
use App\Enums\InquiryStatus;
use App\Enums\LeadSource;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Services\Analytics\ResponseRate;
use App\Services\Entitlements\EntitlementService;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Supplier dashboard numbers (WP-2.8, R-3): totals for the period and the one before it. Profile
 * views, photo views and Messenger opens come from supplier_daily_stats; saves and appreciations
 * are current totals; inquiries are counted live by status; since WP-3.5 lead and proposal events too, plus the
 * nightly response rate once its sample is large enough. Counts only, no personal data (BR-278).
 * Audit R9: the analytics level also decides the insight, not only the history: basic gets the daily trend;
 * Every level compares with the previous period; standard adds top work and inquiries per package; advanced adds the CSV download.
 */
class StatsController extends Controller
{
    /** Period lengths per analytics level (P4-6); daily rollups are kept 13 months (AUD-4). */
    public const DAYS = ['basic' => [30], 'standard' => [30, 90], 'advanced' => [30, 90, 365]];

    public function __invoke(Request $request, Supplier $supplier, EntitlementService $entitlements): JsonResponse
    {
        Gate::authorize('view', $supplier);

        $level = $entitlements->value($supplier, 'analytics.level');
        $allowed = self::DAYS[$level] ?? [30];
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

        $insights = $level !== 'basic';
        $between = [$start->copy()->utc(), $today->copy()->endOfDay()->utc()];

        return response()->json(['data' => [
            'days' => $days,
            'level' => $level,
            'current' => $this->period($supplier, $start, $today),
            // The comparison with the period before is a standard/advanced insight (R9); null on basic.
            // Every plan keeps the previous-period comparison it had before (audit: never take value away from Free).
            'previous' => $this->period($supplier, $previousStart, $start->copy()->subDay()),
            'daily' => array_map(fn (array $day) => array_intersect_key($day, array_flip(['date', 'profile_views', 'contact_clicks'])), $this->daily($supplier, $start, $today)),
            'top_work' => $insights ? $this->topWork($supplier) : null,
            'inquiries_by_package' => $insights ? $this->inquiriesByPackage($supplier, $between) : null,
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

        $byStatus = $this->countedInquiries($supplier, [$from->copy()->startOfDay()->utc(), $to->copy()->endOfDay()->utc()])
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
     * Daily rows for the last 365 days as CSV (R9, advanced only). Same membership check as the stats; the plan is
     * checked on the server so a direct link does not bypass it.
     */
    public function csv(Supplier $supplier, EntitlementService $entitlements): Response
    {
        Gate::authorize('view', $supplier);
        if ($entitlements->value($supplier, 'analytics.level') !== 'advanced') {
            throw new ApiException(403, 'PLAN_REQUIRED', 'Downloading your daily numbers is not included in your plan.');
        }

        $today = LocalDate::now()->startOfDay();
        $lines = ['date,profile_views,photo_views,messenger_opens,inquiries'];
        foreach ($this->daily($supplier, $today->copy()->subDays(364), $today) as $day) {
            $lines[] = implode(',', $day);
        }

        return response(implode("\r\n", $lines)."\r\n", 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="foreventsph-daily-stats-'.$today->toDateString().'.csv"',
        ]);
    }

    /**
     * One row per Manila day from $from to $to, zeros included, so a chart or spreadsheet has no gaps.
     *
     * @return list<array{date: string, profile_views: int, photo_views: int, contact_clicks: int, inquiries: int}>
     */
    private function daily(Supplier $supplier, Carbon $from, Carbon $to): array
    {
        $rows = DB::table('supplier_daily_stats')
            ->where('supplier_id', $supplier->id)
            ->whereBetween('stat_date', [$from->toDateString(), $to->toDateString()])
            ->get(['stat_date', 'profile_views', 'photo_views', 'contact_clicks'])
            ->keyBy(fn ($row) => substr((string) $row->stat_date, 0, 10));

        // Inquiries bucketed by their Manila date in PHP (portable across MySQL and SQLite; at most a year of one supplier's inquiries).
        $inquiries = $this->countedInquiries($supplier, [$from->copy()->utc(), $to->copy()->endOfDay()->utc()])
            ->toBase()->pluck('created_at')
            ->countBy(fn ($at) => Carbon::parse($at, 'UTC')->setTimezone(LocalDate::TIMEZONE)->toDateString());

        $days = [];
        for ($day = $from->copy(); $day->lte($to); $day->addDay()) {
            $date = $day->toDateString();
            $row = $rows[$date] ?? null;
            $days[] = [
                'date' => $date,
                'profile_views' => (int) ($row->profile_views ?? 0),
                'photo_views' => (int) ($row->photo_views ?? 0),
                'contact_clicks' => (int) ($row->contact_clicks ?? 0),
                'inquiries' => (int) ($inquiries[$date] ?? 0),
            ];
        }

        return $days;
    }

    /**
     * The 5 most viewed photos and videos. Per-item views are kept as an all-time total only (daily view rows are
     * pruned after 2 days), so this is labeled "All time", not the chosen period.
     *
     * @return list<array{id: string, caption: string|null, views: int, appreciations: int}>
     */
    private function topWork(Supplier $supplier): array
    {
        return $supplier->portfolioItems()
            ->where('views_count', '>', 0)
            ->orderByDesc('views_count')->orderBy('id')
            ->limit(5)
            ->get(['ulid', 'caption', 'alt_text', 'views_count', 'appreciations_count'])
            ->map(fn ($item) => [
                'id' => $item->ulid,
                'caption' => $item->caption ?: $item->alt_text,
                'views' => (int) $item->views_count,
                'appreciations' => (int) $item->appreciations_count,
            ])->all();
    }

    /**
     * Inquiries in the period per package the customer picked; null name = no package chosen.
     *
     * @param  array{0: Carbon, 1: Carbon}  $between
     * @return list<array{package: string|null, inquiries: int}>
     */
    private function inquiriesByPackage(Supplier $supplier, array $between): array
    {
        return $this->countedInquiries($supplier, $between)
            ->leftJoin('supplier_packages', 'supplier_packages.id', '=', 'supplier_inquiries.supplier_package_id')
            ->selectRaw('supplier_packages.name AS package, COUNT(*) AS total')
            ->groupBy('supplier_packages.name')
            ->orderByDesc('total')
            ->toBase()
            ->get()
            ->map(fn ($row) => ['package' => $row->package, 'inquiries' => (int) $row->total])
            ->all();
    }

    /**
     * Inquiries that count in KPIs: spam excluded like the inbox (is_spam_flagged) and outcome spam (BR-273).
     *
     * @param  array{0: Carbon, 1: Carbon}  $between
     */
    private function countedInquiries(Supplier $supplier, array $between): HasMany
    {
        return $supplier->inquiries()
            ->where('supplier_inquiries.is_spam_flagged', false)
            ->where(fn ($q) => $q->whereNull('supplier_inquiries.outcome')->orWhere('supplier_inquiries.outcome', '!=', InquiryOutcome::Spam->value))
            ->whereBetween('supplier_inquiries.created_at', $between);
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
        $all = fn (string $column) => DB::table('lead_distributions')->where('supplier_id', $supplier->id)->whereBetween($column, $between);
        $leads = fn (string $column) => $all($column)->where('source', LeadSource::Matched)->count(); // received, not applied for (WP-8.1)
        $proposals = fn (string $column) => DB::table('supplier_proposals')->where('supplier_id', $supplier->id)
            ->whereNull('deleted_at')->whereBetween($column, $between)->count();

        return [
            'received' => $leads('distributed_at'),
            'viewed' => $leads('viewed_at'),
            'declined' => $leads('declined_at'),
            'proposals_sent' => $proposals('sent_at'),
            'proposals_accepted' => $proposals('accepted_at'),
            'contact_shares' => $all('contact_shared_at')->count(),
        ];
    }
}
