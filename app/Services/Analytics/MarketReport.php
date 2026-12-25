<?php

namespace App\Services\Analytics;

use App\Enums\EventRequestStatus;
use App\Enums\InquiryOutcome;
use App\Enums\LeadSource;
use App\Enums\LocationType;
use App\Models\Location;
use App\Models\SupplierCategory;
use App\Services\Discovery\LandingPages;
use App\Support\LocalDate;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Admin market report (WP-5.4): a period next to the one before it, what became of event requests, and supply next to
 * demand per service and town. Recorded data only (BR-278), counts only: no customer or visitor data.
 */
final class MarketReport
{
    /** @return array<string, mixed> */
    public static function build(int $days): array
    {
        $local = LocalDate::now()->startOfDay()->subDays($days - 1);
        [$since, $before, $until] = [$local->copy()->utc(), $local->copy()->subDays($days)->utc(), Carbon::now()->addSecond()];

        return [
            'days' => $days,
            'from' => $local->toDateString(),
            'to' => LocalDate::today(),
            'changes' => self::changes($since, $until, $before),
            'journey' => self::journey($since, $until),
            'services' => self::services($since, $until),
            'towns' => self::towns($since, $until),
        ];
    }

    /**
     * The report as table rows for a download.
     *
     * @return list<list<string|int|null>>
     */
    public static function rows(int $days): array
    {
        $report = self::build($days);
        $rows = [["foreventsPh market report, {$report['from']} to {$report['to']}"], [], ['Figure', 'This period', 'Period before']];
        foreach ($report['changes'] as $key => $change) {
            $rows[] = [ucfirst(str_replace('_', ' ', $key)), $change['current'], $change['previous']];
        }
        array_push($rows, [], ['Event requests', 'Requests']);
        foreach ($report['journey'] as $key => $count) {
            $rows[] = [ucfirst(str_replace('_', ' ', $key)), $count];
        }
        foreach (['services' => 'Service', 'towns' => 'Town'] as $key => $label) {
            array_push($rows, [], [$label, 'Businesses now', 'Searches', 'Inquiries', 'Event requests']);
            foreach ($report[$key] as $row) {
                $rows[] = [$row['name'], $row['businesses'], $row['searches'], $row['inquiries'], $row['requests']];
            }
        }

        return $rows;
    }

    /** @return array<string, array{current: int, previous: ?int}> `previous` is null when recording does not reach back that far */
    private static function changes(Carbon $since, Carbon $until, Carbon $before): array
    {
        $counts = fn (Carbon $from, Carbon $to): array => [
            'searches' => self::searches($from, $to)->count(),
            'profile_views' => (int) DB::table('supplier_daily_stats')->where('stat_date', '>=', self::day($from))->where('stat_date', '<', self::day($to, true))->sum('profile_views'),
            'inquiries' => self::inquiries($from, $to)->count(),
            'event_requests' => self::requests($from, $to)->count(),
            'offers_sent' => DB::table('supplier_proposals')->whereNull('deleted_at')->where('sent_at', '>=', $from)->where('sent_at', '<', $to)->count(),
            'businesses_published' => DB::table('suppliers')->whereNull('deleted_at')->where('published_at', '>=', $from)->where('published_at', '<', $to)->count(),
        ];
        [$current, $previous] = [$counts($since, $until), $counts($before, $since)];

        // The first account shows since when there was anything to record. Searches and views started later.
        $started = DB::table('users')->min('created_at');
        $reaches = [
            'searches' => self::reaches(DB::table('search_logs')->min('searched_on'), $before),
            'profile_views' => self::reaches(DB::table('supplier_daily_stats')->min('stat_date'), $before),
        ];
        $rest = $started !== null && Carbon::parse($started)->lte($before);

        return collect($current)->map(fn (int $count, string $key) => ['current' => $count, 'previous' => ($reaches[$key] ?? $rest) ? $previous[$key] : null])->all();
    }

    private static function reaches(?string $first, Carbon $before): bool
    {
        return $first !== null && substr($first, 0, 10) <= self::day($before);
    }

    /** How far the requests made in the period came until now. @return array<string, int> */
    private static function journey(Carbon $since, Carbon $until): array
    {
        $offer = fn (Builder $q) => $q->from('supplier_proposals as p')->join('lead_distributions as l', 'l.id', '=', 'p.lead_distribution_id')
            ->whereColumn('l.event_request_id', 'event_requests.id')->whereNull('p.deleted_at');
        $lead = fn (Builder $q) => $q->from('lead_distributions as l')->whereColumn('l.event_request_id', 'event_requests.id');

        return [
            'made' => self::requests($since, $until)->count(),
            // An application a business only started says nothing to the customer: it counts once its offer is sent.
            'reached_a_business' => self::requests($since, $until)->where(fn (Builder $q) => $q
                ->whereExists(fn (Builder $l) => $lead($l)->where('l.source', LeadSource::Matched->value))
                ->orWhereExists(fn (Builder $p) => $offer($p)->whereNotNull('p.sent_at')))->count(),
            'got_an_offer' => self::requests($since, $until)->whereExists(fn (Builder $q) => $offer($q)->whereNotNull('p.sent_at'))->count(),
            'accepted_an_offer' => self::requests($since, $until)->whereExists(fn (Builder $q) => $offer($q)->whereNotNull('p.accepted_at'))->count(),
            'shared_contact_details' => self::requests($since, $until)->whereExists(fn (Builder $q) => $lead($q)->whereNotNull('l.contact_shared_at'))->count(),
        ];
    }

    /** @return list<array<string, mixed>> */
    private static function services(Carbon $since, Carbon $until): array
    {
        $searches = self::searches($since, $until)->selectRaw('COALESCE(category_id, matched_category_id) AS place, COUNT(*) AS total')->groupBy('place')->pluck('total', 'place');
        // An inquiry goes to a business, not to a service: it counts for the business's main one.
        $inquiries = self::inquiries($since, $until)->join('supplier_category_assignments as a', fn ($join) => $join->on('a.supplier_id', '=', 'supplier_inquiries.supplier_id')->where('a.is_primary', true))
            ->selectRaw('a.supplier_category_id AS place, COUNT(*) AS total')->groupBy('place')->pluck('total', 'place');
        $requests = self::requests($since, $until)->join('event_request_services as s', 's.event_request_id', '=', 'event_requests.id')
            ->selectRaw('s.supplier_category_id AS place, COUNT(*) AS total')->groupBy('place')->pluck('total', 'place');

        return self::table(SupplierCategory::query()->where('is_active', true)->withCount(['suppliers as businesses' => fn ($q) => $q->publiclyEligible()])->orderBy('name')->get()
            ->map(fn (SupplierCategory $category) => [$category->id, $category->name, (int) $category->businesses])->all(), $searches, $inquiries, $requests);
    }

    /** @return list<array<string, mixed>> */
    private static function towns(Carbon $since, Carbon $until): array
    {
        $by = fn (Builder $query) => $query->whereNotNull('location_id')->selectRaw('location_id AS place, COUNT(*) AS total')->groupBy('place')->pluck('total', 'place');

        return self::table(Location::query()->active()->whereIn('type', [LocationType::City, LocationType::Municipality])->orderBy('name')->get()
            ->map(fn (Location $town) => [$town->id, $town->name, LandingPages::businesses($town)])->all(),
            $by(self::searches($since, $until)), $by(self::inquiries($since, $until)), $by(self::requests($since, $until)));
    }

    /** One row per place with anything in it, most asked for first. */
    private static function table(array $places, iterable $searches, iterable $inquiries, iterable $requests): array
    {
        return collect($places)->map(fn (array $place) => [
            'name' => $place[1], 'businesses' => $place[2],
            'searches' => (int) ($searches[$place[0]] ?? 0), 'inquiries' => (int) ($inquiries[$place[0]] ?? 0), 'requests' => (int) ($requests[$place[0]] ?? 0),
        ])->filter(fn (array $row) => $row['businesses'] + $row['searches'] + $row['inquiries'] + $row['requests'] > 0)
            ->sortBy([['requests', 'desc'], ['inquiries', 'desc'], ['searches', 'desc'], ['name', 'asc']])->values()->all();
    }

    /** Inquiries that count, spam left out as in the KPI report (BR-273). `$to` is not part of the period. */
    public static function inquiries(Carbon $from, Carbon $to): Builder
    {
        return DB::table('supplier_inquiries')->whereNull('supplier_inquiries.deleted_at')->where('is_spam_flagged', false)
            ->where(fn (Builder $q) => $q->whereNull('outcome')->orWhere('outcome', '!=', InquiryOutcome::Spam->value))
            ->where('supplier_inquiries.created_at', '>=', $from)->where('supplier_inquiries.created_at', '<', $to);
    }

    private static function requests(Carbon $from, Carbon $to): Builder
    {
        return DB::table('event_requests')->whereNull('event_requests.deleted_at')
            ->whereNotIn('status', [EventRequestStatus::Draft->value, EventRequestStatus::RejectedSpam->value])
            ->where('event_requests.created_at', '>=', $from)->where('event_requests.created_at', '<', $to);
    }

    private static function searches(Carbon $from, Carbon $to): Builder
    {
        return DB::table('search_logs')->where('searched_on', '>=', self::day($from))->where('searched_on', '<', self::day($to, true));
    }

    /** The Manila date of an instant. As an end that is not part of the period, today still counts whole. */
    private static function day(Carbon $at, bool $end = false): string
    {
        $local = $at->copy()->setTimezone(LocalDate::TIMEZONE);

        return ($end && ! $local->isStartOfDay() ? $local->addDay() : $local)->toDateString();
    }
}
