<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Support\LocalDate;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Search insights (WP-9.8): what customers look for, what they do not find, and what a search leads to. Counts from
 * `search_logs` only (kept 90 days, no user or address). A share without anything to count is null (BR-278).
 */
class SearchInsightsController extends Controller
{
    private const ROWS = 15;

    public function __invoke(Request $request): JsonResponse
    {
        $days = (int) ($request->validate(['days' => ['sometimes', 'integer', Rule::in([7, 30, 90])]])['days'] ?? 30);
        $today = LocalDate::now()->startOfDay();
        $from = $today->copy()->subDays($days - 1)->toDateString();
        $logs = fn (): Builder => DB::table('search_logs as s')->where('s.searched_on', '>=', $from);

        // Searches from before WP-9.8 have no token: nothing could be counted for them.
        $totals = $logs()->selectRaw('COUNT(*) AS searches, SUM(CASE WHEN result_count = 0 THEN 1 ELSE 0 END) AS without_results,
            SUM(CASE WHEN corrected_term IS NOT NULL THEN 1 ELSE 0 END) AS corrected,
            SUM(CASE WHEN token IS NOT NULL THEN 1 ELSE 0 END) AS tracked,
            SUM(CASE WHEN profile_clicks > 0 THEN 1 ELSE 0 END) AS clicked, SUM(CASE WHEN inquiries > 0 THEN 1 ELSE 0 END) AS inquired,
            SUM(profile_clicks) AS profile_visits, SUM(inquiries) AS inquiries, COUNT(duration_ms) AS timed, AVG(duration_ms) AS average_ms')->first();
        $n = fn (string $key): int => (int) $totals->{$key};

        return response()->json(['data' => [
            'days' => $days,
            'from' => $from,
            'to' => $today->toDateString(),
            'searches' => $n('searches'),
            'with_results' => $n('searches') - $n('without_results'),
            'zero_result_rate' => self::ratio($n('without_results'), $n('searches')),
            'corrected_rate' => self::ratio($n('corrected'), $n('searches')),
            'click_rate' => self::ratio($n('clicked'), $n('tracked')),
            'inquiry_rate' => self::ratio($n('inquired'), $n('tracked')),
            'profile_visits' => $n('profile_visits'),
            'inquiries' => $n('inquiries'),
            'speed' => [
                'average_ms' => $n('timed') > 0 ? (int) round((float) $totals->average_ms) : null,
                // The slowest 5 in 100 take at least this long.
                'p95_ms' => $n('timed') > 0 ? (int) $logs()->whereNotNull('duration_ms')->orderBy('duration_ms')->offset((int) floor(($n('timed') - 1) * 0.95))->limit(1)->value('duration_ms') : null,
            ],
            'popular_terms' => self::rows($logs()->whereNotNull('normalized_term')->groupBy('normalized_term')
                ->selectRaw('normalized_term AS label, COUNT(*) AS searches, SUM(CASE WHEN profile_clicks > 0 THEN 1 ELSE 0 END) AS clicked, SUM(CASE WHEN inquiries > 0 THEN 1 ELSE 0 END) AS inquired')),
            // The search as typed: a word missing from the dictionary is seen here.
            'zero_result_terms' => self::rows($logs()->whereNotNull('term')->where('result_count', 0)->groupBy('term')->selectRaw('term AS label, COUNT(*) AS searches')),
            'corrections' => self::rows($logs()->whereNotNull('corrected_term')->groupBy('term', 'corrected_term')->selectRaw('term AS label, corrected_term AS corrected, COUNT(*) AS searches')),
            'trending_terms' => $this->trending($today->toDateString(), $today->copy()->subDays(6)->toDateString(), $today->copy()->subDays(13)->toDateString()),
            // Chosen as a filter, or meant by the words.
            'categories' => self::rows($logs()->join('supplier_categories as c', 'c.id', '=', DB::raw('COALESCE(s.category_id, s.matched_category_id)'))->groupBy('c.name')->selectRaw('c.name AS label, COUNT(*) AS searches')),
            'locations' => self::rows($logs()->join('locations as l', 'l.id', '=', 's.location_id')->groupBy('l.name')->selectRaw('l.name AS label, COUNT(*) AS searches')),
        ]]);
    }

    /** Searched more in the last 7 days than in the 7 before, at least 3 times. @return list<array{label: string, searches: int, before: int}> */
    private function trending(string $today, string $week, string $before): array
    {
        return DB::table('search_logs')->whereNotNull('normalized_term')->whereBetween('searched_on', [$before, $today])->groupBy('normalized_term')
            ->selectRaw('normalized_term AS label, SUM(CASE WHEN searched_on >= ? THEN 1 ELSE 0 END) AS searches, SUM(CASE WHEN searched_on < ? THEN 1 ELSE 0 END) AS earlier', [$week, $week])
            ->get()->map(fn (object $row): array => ['label' => $row->label, 'searches' => (int) $row->searches, 'before' => (int) $row->earlier])
            ->filter(fn (array $row): bool => $row['searches'] >= 3 && $row['searches'] > $row['before'])
            ->sortBy([fn (array $a, array $b): int => ($b['searches'] - $b['before']) <=> ($a['searches'] - $a['before']), ['label', 'asc']])
            ->take(self::ROWS)->values()->all();
    }

    /** @return list<array<string, string|int>> */
    private static function rows(Builder $query): array
    {
        return $query->orderByDesc('searches')->orderBy('label')->limit(self::ROWS)->get()
            ->map(fn (object $row): array => array_map(fn ($value) => is_numeric($value) ? (int) $value : $value, [...(array) $row]))
            ->map(fn (array $row): array => [...$row, 'label' => (string) $row['label']])->all();
    }

    /** @return array{value: ?float, numerator: int, denominator: int} */
    private static function ratio(int $numerator, int $denominator): array
    {
        return ['value' => $denominator > 0 ? round($numerator / $denominator, 4) : null, 'numerator' => $numerator, 'denominator' => $denominator];
    }
}
