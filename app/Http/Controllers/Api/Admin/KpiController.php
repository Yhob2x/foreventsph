<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\EventRequestStatus;
use App\Enums\InquiryOutcome;
use App\Enums\LeadSource;
use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Models\SupplierSubscription;
use App\Models\User;
use App\Services\Analytics\ResponseRate;
use App\Support\LocalDate;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Admin KPI report (WP-3.5, MASTER_BLUEPRINT §20.1–20.2). Real recorded data only (BR-278): counts, rates and
 * medians over the chosen period, no benchmarks or projections. A rate or median whose denominator is 0 is null
 * ("Not enough data"). Aggregates and business names only: no customer, contact or visitor data.
 */
class KpiController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $days = (int) ($request->validate(['days' => ['sometimes', 'integer', Rule::in([30, 90])]])['days'] ?? 30);
        // Whole Manila days ending today; $since/$until are UTC instants for timestamp columns.
        $local = LocalDate::now()->startOfDay()->subDays($days - 1);
        $since = $local->copy()->utc();
        $until = Carbon::now();

        return response()->json(['data' => [
            'days' => $days,
            'from' => $local->toDateString(),
            'to' => LocalDate::today(),
            'supply' => $this->supply($since, $until),
            'demand' => $this->demand($since, $until),
            'growth' => $this->growth($since, $until),
            'discovery' => $this->discovery($since, $until),
        ]]);
    }

    /** §20.1: current published suppliers, plus registration → publication time for those published in the period. */
    private function supply(Carbon $since, Carbon $until): array
    {
        $published = Supplier::query()->publiclyEligible()->get(['id', 'verification_status', 'completeness_score', 'base_location_id']);
        $ids = $published->pluck('id');

        $byCategoryArea = DB::table('supplier_category_assignments as a')
            ->join('supplier_categories as c', 'c.id', '=', 'a.supplier_category_id')
            ->join('suppliers as s', 's.id', '=', 'a.supplier_id')
            ->leftJoin('locations as l', 'l.id', '=', 's.base_location_id')
            ->whereIn('a.supplier_id', $ids)->where('c.is_active', true)
            ->groupBy('c.name', 'l.name')
            ->selectRaw('c.name AS category, l.name AS area, COUNT(*) AS suppliers')
            ->orderBy('c.name')->orderBy('l.name')
            ->get()->map(fn ($row) => ['category' => $row->category, 'area' => $row->area, 'suppliers' => (int) $row->suppliers]);

        $daysToPublish = DB::table('suppliers')->whereNull('deleted_at')->whereBetween('published_at', [$since, $until])
            ->get(['created_at', 'published_at'])
            ->map(fn ($row) => Carbon::parse($row->created_at)->diffInHours(Carbon::parse($row->published_at)) / 24)->all();

        $notSubmitted = fn () => Supplier::query()->whereIn('status', [SupplierStatus::Draft, SupplierStatus::Rejected]);

        return [
            'published' => $published->count(),
            // Businesses that cannot be submitted yet for want of a Facebook link, now (WP-9.11).
            'without_facebook_page' => ['count' => $notSubmitted()->whereNull('facebook_url')->count(), 'not_submitted' => $notSubmitted()->count()],
            'by_category_area' => $byCategoryArea,
            'verified_share' => self::ratio($published->where('verification_status', VerificationStatus::Verified)->count(), $published->count()),
            'median_completeness' => self::median($published->pluck('completeness_score')->map(fn ($score) => (int) $score)->all()),
            'median_days_to_publication' => self::median($daysToPublish, 1),
        ];
    }

    /** Sign-ups, the way from a new business to a public one, and the paid plan (WP-9.33). */
    private function growth(Carbon $since, Carbon $until): array
    {
        $accounts = fn () => User::query()->whereBetween('created_at', [$since, $until])->whereDoesntHave('roles', fn ($q) => $q->whereIn('name', ['admin', 'super_admin']));
        $isSupplier = fn ($q) => $q->where('name', 'supplier');
        $businesses = fn () => Supplier::query()->whereBetween('created_at', [$since, $until]);

        // Paid means bought: not a trial and not given by an admin.
        $bought = fn () => SupplierSubscription::query()->where('price_amount', '>', 0)->whereNull('granted_by_user_id')->whereNull('trial_user_id')->whereNotNull('started_at');
        $endedAt = 'COALESCE(expired_at, cancelled_at)';
        // A plan replaced by another bought one goes on, so a business counts as lost only when it has no bought plan now.
        $atStart = $bought()->where('started_at', '<', $since)->whereRaw("({$endedAt} IS NULL OR {$endedAt} >= ?)", [$since])->distinct()->pluck('supplier_id');
        $kept = $bought()->current()->whereIn('supplier_id', $atStart)->distinct()->count('supplier_id');

        $trials = fn () => SupplierSubscription::query()->whereNotNull('trial_user_id');
        // Trials whose time ended in the period, also those a payment replaced early.
        $ended = $trials()->whereRaw('COALESCE(expired_at, cancelled_at, current_period_end) BETWEEN ? AND ?', [$since, $until])->pluck('supplier_id');

        return [
            'new_customers' => $accounts()->whereDoesntHave('roles', $isSupplier)->count(),
            'new_suppliers' => $accounts()->whereHas('roles', $isSupplier)->count(),
            // The same businesses in every step: those created in the period.
            'funnel' => [
                'created' => $businesses()->count(),
                'submitted' => $businesses()->whereNotNull('submitted_at')->count(),
                'published' => $businesses()->whereNotNull('published_at')->count(),
                'verified' => $businesses()->where('verification_status', VerificationStatus::Verified)->count(),
            ],
            'paying_now' => $bought()->current()->distinct()->count('supplier_id'),
            'trials_now' => $trials()->current()->count(),
            'trials_started' => $trials()->whereBetween('started_at', [$since, $until])->count(),
            'trial_conversion' => self::ratio($bought()->whereIn('supplier_id', $ended)->distinct()->count('supplier_id'), $ended->count()),
            'churn' => self::ratio($atStart->count() - $kept, $atStart->count()),
        ];
    }

    /** §20.2 demand and lead quality, all within the period. */
    private function demand(Carbon $since, Carbon $until): array
    {
        $inquiries = fn () => DB::table('supplier_inquiries')->whereNull('deleted_at')->whereBetween('created_at', [$since, $until]);
        $notSpam = fn (Builder $q) => $q->where('is_spam_flagged', false)
            ->where(fn ($o) => $o->whereNull('outcome')->orWhere('outcome', '!=', InquiryOutcome::Spam->value));
        $requests = fn () => DB::table('event_requests')->whereNull('deleted_at')->whereBetween('created_at', [$since, $until])
            ->where('status', '!=', EventRequestStatus::Draft->value);

        $inquiryDates = $notSpam($inquiries())->pluck('created_at');
        $requestDates = $requests()->pluck('created_at');
        $months = [];
        // shortcut: months grouped in PHP (portable across MySQL and the SQLite test DB); fine at Negros scale.
        foreach (['inquiries' => $inquiryDates, 'event_requests' => $requestDates] as $key => $dates) {
            foreach ($dates as $date) {
                $month = Carbon::parse($date)->setTimezone(LocalDate::TIMEZONE)->format('Y-m');
                $months[$month] ??= ['month' => $month, 'inquiries' => 0, 'event_requests' => 0];
                $months[$month][$key]++;
            }
        }
        ksort($months);

        $matchedRequests = $requests()->whereNotNull('matched_at')->pluck('id');
        $leadCount = DB::table('lead_distributions')->where('source', LeadSource::Matched)->whereIn('event_request_id', $matchedRequests)->count();

        $responseRate = ResponseRate::platform($since, $until);

        // First response: the supplier's first reply in Messages, or the first proposal sent on a lead.
        $hours = $notSpam($inquiries())
            ->selectRaw("created_at, (SELECT MIN(m.created_at) FROM inquiry_messages m WHERE m.supplier_inquiry_id = supplier_inquiries.id AND m.sender_role = 'supplier') AS first_reply_at")
            ->get()->whereNotNull('first_reply_at')
            ->map(fn ($row) => Carbon::parse($row->created_at)->diffInMinutes(Carbon::parse($row->first_reply_at)) / 60)
            ->merge(DB::table('lead_distributions as l')->where('l.source', LeadSource::Matched)->whereBetween('l.distributed_at', [$since, $until])
                ->selectRaw('l.distributed_at, (SELECT MIN(p.sent_at) FROM supplier_proposals p WHERE p.lead_distribution_id = l.id AND p.deleted_at IS NULL) AS first_sent_at')
                ->get()->whereNotNull('first_sent_at')
                ->map(fn ($row) => Carbon::parse($row->distributed_at)->diffInMinutes(Carbon::parse($row->first_sent_at)) / 60))
            ->all();

        $proposals = DB::table('supplier_proposals')->whereNull('deleted_at')->whereBetween('sent_at', [$since, $until]);
        $allInquiries = $inquiries()->count();
        $allRequests = $requests()->count();
        $spam = $inquiries()->where(fn ($q) => $q->where('is_spam_flagged', true)->orWhere('outcome', InquiryOutcome::Spam->value))->count()
            + $requests()->where('status', EventRequestStatus::RejectedSpam->value)->count();

        return [
            'inquiries' => $inquiryDates->count(),
            'event_requests' => $requestDates->count(),
            'by_month' => array_values($months),
            'matched_suppliers_per_request' => [
                'value' => $matchedRequests->isEmpty() ? null : round($leadCount / $matchedRequests->count(), 1),
                'requests' => $matchedRequests->count(),
            ],
            'response_rate' => [
                'value' => ResponseRate::rate($responseRate['responded'], $responseRate['sample']),
                'numerator' => $responseRate['responded'],
                'denominator' => $responseRate['sample'],
                'min_sample' => ResponseRate::MIN_SAMPLE,
            ],
            'median_first_response_hours' => self::median($hours, 1),
            'proposal_acceptance' => self::ratio((clone $proposals)->whereNotNull('accepted_at')->count(), (clone $proposals)->count()),
            // BR-274: self-reported by the supplier, never a confirmed booking or revenue.
            'self_reported_bookings' => $notSpam($inquiries())->where('outcome', InquiryOutcome::Booked->value)->count(),
            'spam_rate' => self::ratio($spam, $allInquiries + $allRequests),
            'profile_to_inquiry' => self::ratio($inquiryDates->count(), (int) DB::table('supplier_daily_stats')
                ->whereBetween('stat_date', self::dates($since, $until))->sum('profile_views')),
        ];
    }

    /** §20.2 discovery: search_logs (kept 90 days) and profile views. What a search leads to is in SearchInsightsController. */
    private function discovery(Carbon $since, Carbon $until): array
    {
        $logs = fn () => DB::table('search_logs as s')->whereBetween('s.searched_on', self::dates($since, $until));
        $top = fn (Builder $q, string $label) => $q->groupBy($label)->selectRaw("{$label} AS label, COUNT(*) AS searches")
            ->orderByDesc('searches')->orderBy($label)->limit(10)->get()
            ->map(fn ($row) => ['label' => $row->label, 'searches' => (int) $row->searches])->all();

        $mostViewed = DB::table('supplier_daily_stats as d')->join('suppliers as su', 'su.id', '=', 'd.supplier_id')
            ->whereNull('su.deleted_at')
            ->whereBetween('d.stat_date', self::dates($since, $until))
            ->groupBy('su.id', 'su.name', 'su.slug')
            ->selectRaw('su.name, su.slug, SUM(d.profile_views) AS views')
            ->havingRaw('SUM(d.profile_views) > 0')
            ->orderByDesc('views')->orderBy('su.id')->limit(10)->get()
            ->map(fn ($row) => ['name' => $row->name, 'slug' => $row->slug, 'views' => (int) $row->views])->all();

        return [
            'searches' => $logs()->count(),
            'zero_result_searches' => $logs()->where('s.result_count', 0)->count(),
            'top_terms' => $top($logs()->whereNotNull('s.term'), 's.term'),
            'top_categories' => $top($logs()->join('supplier_categories as c', 'c.id', '=', 's.category_id'), 'c.name'),
            'top_locations' => $top($logs()->join('locations as l', 'l.id', '=', 's.location_id'), 'l.name'),
            'most_viewed_suppliers' => $mostViewed,
            // Visits that came through a shared link (?ref=share-…), de-duplicated per visitor and day. Admin only.
            'share_visits' => (int) DB::table('supplier_daily_stats')->whereBetween('stat_date', self::dates($since, $until))->sum('share_visits'),
        ];
    }

    /** @return array{value: ?float, numerator: int, denominator: int} */
    /** The Manila calendar dates of the period, for date columns (stat_date, searched_on). */
    private static function dates(Carbon $since, Carbon $until): array
    {
        return [$since->copy()->setTimezone(LocalDate::TIMEZONE)->toDateString(), $until->copy()->setTimezone(LocalDate::TIMEZONE)->toDateString()];
    }

    private static function ratio(int $numerator, int $denominator): array
    {
        return ['value' => $denominator > 0 ? round($numerator / $denominator, 4) : null, 'numerator' => $numerator, 'denominator' => $denominator];
    }

    /**
     * @param  list<int|float>  $values
     * @return array{value: int|float|null, sample: int}
     */
    private static function median(array $values, int $precision = 0): array
    {
        if ($values === []) {
            return ['value' => null, 'sample' => 0];
        }
        sort($values);
        $middle = intdiv(count($values), 2);
        $median = count($values) % 2 ? $values[$middle] : ($values[$middle - 1] + $values[$middle]) / 2;

        return ['value' => round($median, $precision), 'sample' => count($values)];
    }
}
