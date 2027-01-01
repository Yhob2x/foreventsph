<?php

namespace App\Support\Discovery;

use App\Models\Supplier;
use App\Services\EventRequests\LeadMatchingService;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;

/**
 * One search from the box to the results (WP-9.8): the spelling is put right, SearchIntent reads what is meant, and
 * matches get a relevance score. Only words nobody knows are corrected, and `exact` switches that off
 * ("Search instead for …"). Filters are never touched here.
 */
final class SearchQuery
{
    /** What a match is worth, best one counts (owner's starting weights, 2026-12-25). */
    public const WEIGHTS = ['name' => 100, 'name_start' => 97, 'service' => 95, 'category' => 90, 'keyword' => 80, 'fuzzy' => 70, 'synonym' => 65, 'description' => 45, 'portfolio' => 35];

    private const MAX_CORRECTIONS = 6;

    private function __construct(
        public readonly string $typed,
        public readonly string $used,
        public readonly SearchIntent $intent,
        /** A likely meaning that is only asked about: "Did you mean …?" */
        public readonly ?string $suggestion = null,
    ) {}

    public static function resolve(string $typed, bool $exact = false): self
    {
        $typed = trim($typed);
        if ($exact) {
            return new self($typed, $typed, SearchIntent::parse($typed));
        }
        $raw = SearchText::rawTokens($typed);
        [$words, $corrected] = SearchDictionary::correct($raw);
        $used = $corrected === [] ? $typed : implode(' ', $words);
        $intent = SearchIntent::parse($used, self::singular($corrected));

        $guess = null;
        $left = [];
        foreach (array_slice($intent->unknown, 0, self::MAX_CORRECTIONS) as $unknown) {
            $at = array_search($unknown, self::singular($words), true);
            if ($at === false || mb_strlen($unknown) < 4 || SearchVocabulary::has($unknown) || self::suppliersWrite($unknown)) {
                continue;
            }
            if (($joined = self::joined($words, $at)) !== null) {
                [$from, $word] = $joined;
                array_splice($words, $from, 2, [$word]);
                $corrected[] = $word;
            } elseif ($parts = SearchVocabulary::split($words[$at])) {
                array_splice($words, $at, 1, $parts);
                $corrected = [...$corrected, ...$parts];
            } elseif ($near = SearchVocabulary::closest($unknown)) {
                if ($near['sure']) {
                    $words[$at] = $near['word'];
                    $corrected[] = $near['word'];
                } else {
                    $guess = [...($guess ?? []), $unknown => $near['word']];
                    $left[] = $unknown;
                }
            } else {
                $left[] = $unknown;
            }
        }
        if ($corrected !== []) {
            $used = implode(' ', $words);
            $intent = SearchIntent::parse($used, self::singular($corrected));
        }
        // Nobody matches the words as they are: the nearest spelling that does find someone is searched instead of asked about.
        if ($left !== [] && ! self::findsSomeone($intent, $used)) {
            $nearest = [];
            foreach ($left as $unknown) {
                $nearest[$unknown] = SearchVocabulary::closest($unknown, wide: true)['word'] ?? $unknown;
            }
            $near = implode(' ', array_map(fn (string $w): string => $nearest[SearchText::singular($w)] ?? $w, $words));
            $nearIntent = SearchIntent::parse($near, self::singular([...$corrected, ...array_values($nearest)]));
            if ($near !== implode(' ', $words) && self::findsSomeone($nearIntent, $near)) {
                return new self($typed, $near, $nearIntent);
            }
        }
        $suggestion = $guess === null ? null : implode(' ', array_map(fn (string $w): string => $guess[SearchText::singular($w)] ?? $w, $words));

        return new self($typed, $used, $intent, $suggestion);
    }

    public function corrected(): bool
    {
        return $this->used !== $this->typed;
    }

    /** The search without the places it names, for "elsewhere" results. Null when it names none or nothing is left. */
    public function withoutPlaces(): ?string
    {
        $places = [...$this->intent->placeWords, 'in', 'near', 'sa', 'city', 'at'];
        $rest = array_filter(SearchText::rawTokens($this->used), fn (string $w): bool => ! in_array(SearchText::singular($w), $places, true));

        return $this->intent->placeWords === [] || $rest === [] ? null : implode(' ', $rest);
    }

    /** @param Builder<Supplier> $query */
    public function apply(Builder $query): void
    {
        $this->intent->apply($query, $this->used);
    }

    /**
     * Best match first: each supplier gets the weight of its strongest match (0 to 100).
     *
     * @param  Builder<Supplier>  $query
     */
    public function orderByRelevance(Builder $query): void
    {
        $term = mb_strtolower(SearchIntent::escape($this->used));
        $like = '%'.$term.'%';
        $intent = $this->intent;
        $offer = fn (string $table, string $test): string => "EXISTS (SELECT 1 FROM {$table} o WHERE o.supplier_id = suppliers.id AND o.is_active = 1 AND o.deleted_at IS NULL AND {$test})";
        $in = fn (string $sql, array $ids): string => str_replace('?', implode(',', array_fill(0, count($ids), '?')), $sql);
        $category = 'EXISTS (SELECT 1 FROM supplier_category_assignments a WHERE a.supplier_id = suppliers.id AND a.supplier_category_id IN (?))';
        $direct = array_values(array_diff($intent->categories, $intent->corrected, $intent->implied));

        $cases = $bindings = [];
        $when = function (string $sql, string $weight, array $values, ?array $ids = null) use (&$cases, &$bindings, $in): void {
            if ($ids === []) {
                return;
            }
            $cases[] = 'WHEN '.($ids === null ? $sql : $in($sql, $ids)).' THEN '.self::WEIGHTS[$weight];
            $bindings = [...$bindings, ...$values, ...($ids ?? [])];
        };
        if ($term !== '') {
            $when('LOWER(suppliers.name) = ?', 'name', [$term]);
            $when('suppliers.name LIKE ?', 'name_start', [$term.'%']);
            $when($offer('supplier_services', 'LOWER(o.name) = ?'), 'service', [$term]);
            $when($offer('supplier_packages', 'LOWER(o.name) = ?'), 'service', [$term]);
        }
        $when($category, 'category', [], $direct);
        $when('EXISTS (SELECT 1 FROM supplier_attribute_values v WHERE v.supplier_id = suppliers.id AND v.category_attribute_option_id IN (?))', 'category', [], $intent->details);
        if ($term !== '') {
            $when('suppliers.name LIKE ?', 'keyword', [$like]);
            $when($offer('supplier_services', 'o.name LIKE ?'), 'keyword', [$like]);
            $when($offer('supplier_packages', 'o.name LIKE ?'), 'keyword', [$like]);
        }
        $when('EXISTS (SELECT 1 FROM supplier_event_types e WHERE e.supplier_id = suppliers.id AND e.event_type_id IN (?))', 'keyword', [], $intent->events);
        $when($category, 'fuzzy', [], $intent->corrected);
        $when($category, 'synonym', [], $intent->implied);
        if ($term !== '') {
            $when('(suppliers.tagline LIKE ? OR suppliers.description LIKE ?)', 'description', [$like, $like]);
        }
        if ($cases !== []) {
            $query->orderByRaw('CASE '.implode(' ', $cases).' ELSE '.self::WEIGHTS['portfolio'].' END DESC', $bindings);
        }
    }

    /**
     * Equally relevant suppliers: good profiles before unfinished ones, verified first, then the response rate and
     * recent activity, as leads are given out (O-02). What is left is a tie, and those take turns: the order moves on
     * every Manila day and stays put within it, so pages never repeat or skip a supplier (BR-098). No plan is read (BR-092).
     *
     * @param  Builder<Supplier>  $query
     */
    public static function orderByFairness(Builder $query): void
    {
        $day = intdiv(Carbon::parse(LocalDate::today())->getTimestamp(), 86400);
        $query->orderByRaw('CASE WHEN completeness_score >= ? THEN ? ELSE completeness_score END DESC', [LeadMatchingService::GOOD_PROFILE, LeadMatchingService::GOOD_PROFILE])
            ->orderByRaw("CASE WHEN verification_status = 'verified' THEN 0 ELSE 1 END")
            // Null until its sample reaches the minimum (BR-275): "no data" ranks as a neutral 0.5 (WP-3.6), so a measured low rate never outranks a new supplier.
            ->orderByRaw('COALESCE(response_rate, 0.5) DESC')
            ->orderByRaw('CASE WHEN last_activity_at >= ? THEN 0 ELSE 1 END', [now()->subDays(30)])
            // The step changes with the day as well: a fixed step only turned the same circle, so its neighbours always had the same order.
            ->orderByRaw('(suppliers.id * ? + ?) % 1009', [1 + $day * 271 % 1008, $day * 271 % 1009])
            ->orderBy('suppliers.id');
    }

    private static function findsSomeone(SearchIntent $intent, string $words): bool
    {
        return Supplier::query()->publiclyEligible()->tap(fn (Builder $q) => $intent->apply($q, $words))->exists();
    }

    /** A word some public supplier uses is no mistake. */
    private static function suppliersWrite(string $word): bool
    {
        return Supplier::query()->publiclyEligible()->where(fn (Builder $q) => SearchIntent::textHolds($q, $word))->exists();
    }

    /** "photo graphy" is one word: its neighbour on either side completes it. @param list<string> $words @return array{int, string}|null */
    private static function joined(array $words, int $at): ?array
    {
        foreach ([$at - 1, $at] as $from) {
            $word = ($words[$from] ?? '').($words[$from + 1] ?? '');
            if (isset($words[$from], $words[$from + 1]) && SearchVocabulary::has($word)) {
                return [$from, $word];
            }
        }

        return null;
    }

    /** @param list<string> $words @return list<string> */
    private static function singular(array $words): array
    {
        return array_map(SearchText::singular(...), $words);
    }
}
