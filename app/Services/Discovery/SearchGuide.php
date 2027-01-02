<?php

namespace App\Services\Discovery;

use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\CategoryAttributeOption;
use App\Models\SearchLog;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Support\Discovery\AttributeFilter;
use App\Support\Discovery\SearchIntent;
use App\Support\Discovery\SearchQuery;
use App\Support\Discovery\SearchText;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

/**
 * Ways on from a search (WP-9.8): suggestions while typing, related categories and searches, popular searches, and
 * what to show when nothing matches. Everything it offers has public suppliers behind it, so no suggestion is a dead end.
 */
class SearchGuide
{
    /** Services customers often need together. Unknown or empty categories are left out; the rest is filled by size. */
    private const RELATED = [
        'photography' => ['videography', 'hair-makeup', 'event-styling-florists'],
        'videography' => ['photography', 'sounds-lights', 'event-coordinators'],
        'catering' => ['cakes-desserts', 'venues', 'rentals'],
        'venues' => ['catering', 'event-styling-florists', 'event-coordinators'],
        'event-styling-florists' => ['rentals', 'event-coordinators', 'venues'],
        'event-coordinators' => ['event-styling-florists', 'hosts-entertainment', 'venues'],
        'hair-makeup' => ['photography', 'rentals', 'event-styling-florists'],
        'sounds-lights' => ['hosts-entertainment', 'rentals', 'videography'],
        'hosts-entertainment' => ['sounds-lights', 'event-coordinators', 'photography'],
        'cakes-desserts' => ['catering', 'souvenirs', 'event-styling-florists'],
        'rentals' => ['event-styling-florists', 'sounds-lights', 'transportation'],
        'souvenirs' => ['cakes-desserts', 'event-styling-florists', 'rentals'],
        'transportation' => ['event-coordinators', 'rentals', 'venues'],
    ];

    /**
     * What the page says about a search. `related_searches` are details public suppliers of the category declared.
     *
     * @return array<string, mixed>
     */
    public function describe(SearchQuery $search, ?SearchLog $log, int $total): array
    {
        $matched = $this->matched($search);

        return [
            'id' => $log?->token,
            'query' => $search->typed,
            'used' => $search->used,
            'corrected' => $search->corrected(),
            'suggestion' => $search->suggestion,
            'total' => $total,
            'related_categories' => $this->related($matched),
            'related_searches' => $this->relatedSearches($matched, $search),
        ];
    }

    /** Suggestions while typing; without text the popular searches. @return array<string, list<mixed>> */
    public function suggest(string $text): array
    {
        $empty = ['terms' => [], 'categories' => [], 'suppliers' => [], 'popular' => []];
        if (mb_strlen($text) < 2) {
            return [...$empty, 'popular' => $this->popular()];
        }
        $search = SearchQuery::resolve($text);
        $like = '%'.SearchIntent::escape($search->used).'%';
        $start = SearchIntent::escape($search->used).'%';
        $last = Arr::last(SearchText::rawTokens($search->used)) ?? '';

        // A category by its name so far ("cat"), or by what the words mean ("kainan").
        $categories = $this->withSuppliers()->where(fn (Builder $q) => $q->where('name', 'like', $start)->orWhere('name', 'like', '% '.$start)
            ->orWhereIn('supplier_categories.id', $search->intent->categories))->limit(3)->get();
        $suppliers = trim($like, '%') === '' ? new Collection : Supplier::query()->publiclyEligible()->where('name', 'like', $like)
            ->orderByRaw('CASE WHEN name LIKE ? THEN 0 ELSE 1 END', [$start])
            ->tap(SearchQuery::orderByFairness(...))
            ->with(['logo', 'baseLocation' => fn ($q) => $q->where('locations.is_active', true), 'categories' => fn ($q) => $q->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order')])
            ->limit(4)->get(['suppliers.id', 'slug', 'name', 'logo_media_asset_id', 'base_location_id']);
        $terms = [
            ...($search->corrected() ? [$search->used] : []),
            ...($search->suggestion !== null ? [$search->suggestion] : []),
            ...(mb_strlen($last) >= 2 ? $this->declared()->filter(fn (string $label): bool => str_starts_with($label, $last) || str_contains($label, ' '.$last))->all() : []),
        ];

        return [
            'terms' => array_slice(array_values(array_unique(array_diff($terms, [mb_strtolower($text)]))), 0, 3),
            'categories' => $this->cards($categories),
            'suppliers' => $suppliers->map(fn (Supplier $s): array => [
                'slug' => $s->slug, 'name' => $s->name, 'category' => $s->categories->first()?->name,
                'location' => $s->baseLocation?->name, 'logo_url' => PublicSupplierResource::publicMediaUrl($s->logo),
            ])->all(),
            'popular' => [],
        ];
    }

    /**
     * Popular searches of the last 30 days. Typed text is public here, so only searches made of words from our own lists
     * are shown: no names, no contact details, nothing offensive.
     *
     * @return list<string>
     */
    public function popular(): array
    {
        return Cache::remember('popular-searches', now()->addMinutes(10), fn (): array => SearchLog::query()
            ->where('searched_on', '>=', LocalDate::now()->subDays(30)->toDateString())->whereNotNull('normalized_term')->where('result_count', '>', 0)
            ->groupBy('normalized_term')->havingRaw('COUNT(*) >= 3')->orderByRaw('COUNT(*) DESC')->orderBy('normalized_term')
            ->selectRaw('normalized_term, MIN(COALESCE(corrected_term, term)) AS shown')->limit(30)->toBase()->get()
            ->filter(function (object $row): bool {
                $intent = SearchIntent::parse($row->shown);

                return $intent->unknown === [] && $intent->nameWords === [] && ($intent->categories !== [] || $intent->details !== [] || $intent->events !== []);
            })->pluck('shown')->unique()->take(5)->values()->all());
    }

    /**
     * When nothing matches: the same filters first, because suppliers can match when no photo does. Then the same search and date with any availability, then without its place, then without the other filters. The first that finds
     * someone is offered as such, apart from the results; the customer's own filters stay as they are.
     *
     * @param  array<string, mixed>  $filters  validated discovery filters
     * @return array{relaxed: ?string, query: array<string, string>, total: int, suppliers: Collection<int, Supplier>, related_categories: list<array<string, mixed>>}
     */
    public function alternatives(array $filters): array
    {
        $details = AttributeFilter::parse($filters['attr'] ?? null, $filters['category'] ?? null);
        $search = isset($filters['q']) ? SearchQuery::resolve($filters['q'], (bool) ($filters['exact'] ?? false)) : null;
        $anywhere = $search?->withoutPlaces();
        $q = $anywhere ?? $search?->used;
        $steps = ['photos' => $filters];
        // The same date, whatever the business said about it: closer than another place or no date at all.
        if (isset($filters['date']) && in_array($filters['availability'] ?? null, ['available', 'limited'], true)) {
            $steps['availability'] = Arr::except($filters, ['availability']);
        }
        if (isset($filters['location']) || $anywhere !== null) {
            $steps['location'] = array_filter([...Arr::except($filters, ['location', 'exact']), 'q' => $q], fn ($v) => $v !== null);
        }
        if (array_intersect_key($filters, array_flip(['event', 'date', 'min_price', 'max_price', 'verified', 'guests', 'packages', 'attr'])) !== []) {
            $steps['filters'] = array_filter(['q' => $q, 'category' => $filters['category'] ?? null], fn ($v) => $v !== null);
        }
        $matched = $search === null ? [] : $this->matched($search);
        if (isset($filters['category'])) {
            $matched = [...$matched, ...SupplierCategory::query()->where('slug', $filters['category'])->pluck('id')->all()];
        }
        $result = ['relaxed' => null, 'query' => [], 'total' => 0, 'suppliers' => new Collection, 'related_categories' => $this->related($matched, includeMatched: true)];
        foreach ($steps as $relaxed => $wider) {
            if ($wider === [] && $relaxed !== 'photos') {
                continue;
            }
            $found = Supplier::query()->publiclyEligible()->matchingDiscovery($wider + (isset($wider['attr']) ? ['attributes' => $details['supplier'], 'album_attributes' => $details['album']] : []));
            if ($total = (clone $found)->count()) {
                $suppliers = $found->tap(SearchQuery::orderByFairness(...))->limit(4)->withPublicCard()->withAvailabilityOn($wider['date'] ?? null)->get();

                return [...$result, 'relaxed' => $relaxed, 'query' => array_map(strval(...), $wider), 'total' => $total, 'suppliers' => $suppliers];
            }
        }

        return $result;
    }

    /** @return list<int> categories the search asks for, by name or through a detail */
    private function matched(SearchQuery $search): array
    {
        $details = $search->intent->details;

        return array_values(array_unique([...$search->intent->categories, ...($details === [] ? [] : CategoryAttributeOption::query()->whereKey($details)
            ->with('attribute:id,supplier_category_id')->get()->pluck('attribute.supplier_category_id')->all())]));
    }

    /** @param list<int> $matched @return list<array{slug: string, name: string}> */
    private function related(array $matched, bool $includeMatched = false): array
    {
        $slugs = SupplierCategory::query()->whereKey($matched)->pluck('slug');
        $wanted = $slugs->flatMap(fn (string $slug): array => self::RELATED[$slug] ?? [])->diff($slugs)->unique();
        $wanted = $includeMatched ? $slugs->merge($wanted) : $wanted;
        $found = $this->withSuppliers()->when(! $includeMatched, fn (Builder $q) => $q->whereKeyNot($matched))->get()
            ->sortBy(fn (SupplierCategory $c): int => ($at = $wanted->values()->search($c->slug)) === false ? 100 : $at);

        return $this->cards($found->take(4));
    }

    /** @param list<int> $matched @return list<string> */
    private function relatedSearches(array $matched, SearchQuery $search): array
    {
        if ($matched === []) {
            return [];
        }
        $typed = SearchText::tokens($search->used);

        return $this->declared($matched)->reject(fn (string $label): bool => array_intersect(SearchText::tokens($label), $typed) !== [])->take(4)->values()->all();
    }

    /** Details at least one public supplier declared, most common first. @param list<int>|null $categories @return Collection<int, string> */
    private function declared(?array $categories = null): Collection
    {
        $public = Supplier::query()->publiclyEligible()->select('suppliers.id');

        return CategoryAttributeOption::query()->where('category_attribute_options.is_active', true)
            ->join('supplier_attribute_values as v', 'v.category_attribute_option_id', '=', 'category_attribute_options.id')->whereIn('v.supplier_id', $public)
            ->whereHas('attribute', fn (Builder $a) => $a->where('is_active', true)->where('scope', 'supplier')->where('key', '!=', 'language')
                ->when($categories, fn (Builder $q) => $q->whereIn('supplier_category_id', $categories)))
            ->groupBy('category_attribute_options.label')->orderByRaw('COUNT(DISTINCT v.supplier_id) DESC')->orderBy('category_attribute_options.label')
            ->toBase()->pluck('category_attribute_options.label')->map(fn (string $label): string => mb_strtolower($label));
    }

    /** @return Builder<SupplierCategory> */
    private function withSuppliers(): Builder
    {
        return SupplierCategory::query()->active()->whereHas('suppliers', fn (Builder $q) => $q->publiclyEligible());
    }

    /** @param Collection<int, SupplierCategory> $categories @return list<array{slug: string, name: string}> */
    private function cards(Collection $categories): array
    {
        return $categories->map(fn (SupplierCategory $c): array => ['slug' => $c->slug, 'name' => $c->name])->values()->all();
    }
}
