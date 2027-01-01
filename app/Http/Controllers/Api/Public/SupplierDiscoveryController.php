<?php

namespace App\Http\Controllers\Api\Public;

use App\Enums\MediaProcessingStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\Location;
use App\Models\SearchLog;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Services\Discovery\SearchGuide;
use App\Support\Discovery\AttributeFilter;
use App\Support\Discovery\SearchQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SupplierDiscoveryController extends Controller
{
    /** `most_viewed` (WP-3.5, BR-096/BR-271): `views_30d`, refreshed nightly by `suppliers:refresh-views`. */
    private const SORTS = ['relevance', 'newest', 'price_low', 'price_high', 'most_viewed'];

    /** The filters every supplier search takes; `q` and filters always work together. @return array<string, list<mixed>> */
    public static function filterRules(): array
    {
        return [
            'q' => ['sometimes', 'string', 'min:2', 'max:100'],
            // "Search instead for …" (WP-9.8): the words as typed, without spelling corrections.
            'exact' => ['sometimes', 'boolean'],
            'category' => ['sometimes', 'string', 'max:160'],
            'location' => ['sometimes', 'string', 'max:160'],
            'event' => ['sometimes', 'string', 'max:160'],
            // Leaves out suppliers who marked this date as taken (BR-097).
            'date' => ['bail', 'sometimes', 'date_format:Y-m-d'],
            'min_price' => ['sometimes', 'numeric', 'min:0', 'max:9999999999.99'],
            'max_price' => ['sometimes', 'numeric', 'min:0', 'max:9999999999.99'],
            'verified' => ['sometimes', 'boolean'],
            'packages' => ['sometimes', 'boolean'],
            'guests' => ['sometimes', 'integer', 'min:1', 'max:65535'],
            'attr' => ['sometimes', 'string', 'max:500'],
        ];
    }

    public function index(Request $request)
    {
        return $this->results($this->filters($request), logged: true);
    }

    public function byCategory(Request $request, SupplierCategory $category)
    {
        abort_unless($category->is_active, 404);

        return $this->results([...$this->filters($request), 'category' => $category->slug]);
    }

    public function byLocation(Request $request, Location $location)
    {
        abort_unless($location->is_active, 404);

        return $this->results([...$this->filters($request), 'location' => $location->slug]);
    }

    /** The same list for a page that shows a few suppliers by itself: nobody searched, so nothing is logged. */
    public function shown(array $filters)
    {
        return $this->results($filters);
    }

    private function filters(Request $request): array
    {
        return $request->validate([
            ...self::filterRules(),
            'sort' => ['sometimes', Rule::in(self::SORTS)],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);
    }

    public function show(Supplier $supplier): PublicSupplierResource
    {
        abort_unless(Supplier::query()->whereKey($supplier->getKey())->publiclyEligible()->exists(), 404);

        return $this->profile($supplier);
    }

    /** What customers see of a business. The caller decides who may see it: everybody (show) or its own team (a preview). */
    public function profile(Supplier $supplier): PublicSupplierResource
    {
        $supplier->load([
            'baseLocation' => fn ($q) => $q->where('locations.is_active', true)->with('parent'),
            'categories' => fn ($q) => $q->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order'),
            'eventTypes' => fn ($q) => $q->where('event_types.is_active', true)->orderBy('event_types.name'),
            'serviceAreas' => fn ($q) => $q->where('locations.is_active', true)->orderBy('locations.name')->with('parent'),
            'services' => fn ($q) => $q->where('is_active', true)->whereHas('category', fn ($category) => $category->where('is_active', true))
                ->orderBy('sort_order')->orderBy('name')->with(['category' => fn ($category) => $category->where('is_active', true)]),
            'packages' => fn ($q) => $q->where('is_active', true)->teamAnswered()->orderBy('sort_order')->orderBy('name')->with([
                'category' => fn ($category) => $category->where('is_active', true), 'service', 'fullEventType',
            ]),
            'portfolioItems' => fn ($q) => $q->publicWork()->orderBy('sort_order')->orderBy('id')
                ->with(['mediaAsset' => fn ($media) => $media->where('processing_status', MediaProcessingStatus::Ready)->where('visibility', 'public')]),
            // Event albums (WP-2.10): the resource keeps only those with at least one public item.
            'portfolioAlbums' => fn ($q) => $q->where('visibility', 'visible')->orderBy('sort_order')->orderBy('id')
                ->with(['eventType' => fn ($e) => $e->where('is_active', true), 'location', 'category' => fn ($c) => $c->where('is_active', true), 'tagOptions', 'publicCollaborators']),
            'publicCollaborations', // WP-2.17
            'logo', 'cover',
            'previewPhotos' => fn ($q) => $q->limit(4),
            'attributeValues' => Supplier::publicAttributeValues(...),
        ])->loadPublicCounts()->loadMax(['packages as guest_capacity' => Supplier::mainCategoryPackages(...)], 'max_guests');

        return new PublicSupplierResource($supplier);
    }

    /** Whether the business marked this date as taken (BR-097). "No" means it said nothing, not that it is free. */
    public function availability(Request $request, Supplier $supplier): JsonResponse
    {
        abort_unless(Supplier::query()->whereKey($supplier->getKey())->publiclyEligible()->exists(), 404);
        $date = $request->validate(['date' => ['required', 'date_format:Y-m-d']])['date'];

        return response()->json(['data' => ['unavailable' => $supplier->unavailableDates()->whereDate('date', $date)->exists()]]);
    }

    private function results(array $filters, bool $logged = false)
    {
        $started = hrtime(true);
        $query = Supplier::query()->publiclyEligible();

        // Category details need exactly one category (WP-2.12, §6).
        $parsed = AttributeFilter::parse($filters['attr'] ?? null, $filters['category'] ?? null);
        $filters['attributes'] = $parsed['supplier'];
        // Album tags on the supplier list: suppliers with a visible album carrying the tag (WP-2.13).
        $filters['album_attributes'] = $parsed['album'];
        $search = trim((string) ($filters['q'] ?? '')) === '' ? null : SearchQuery::resolve($filters['q'], (bool) ($filters['exact'] ?? false));
        $filters['search'] = $search;
        $query->matchingDiscovery($filters);

        $sort = $filters['sort'] ?? 'relevance';
        if ($sort === 'newest') {
            $query->orderByDesc('published_at')->orderByDesc('id');
        } elseif ($sort === 'most_viewed') {
            $query->orderByDesc('views_30d')->orderBy('id');
        } elseif ($sort === 'price_low') {
            $query->orderByPackagePrice(isset($filters['guests']) ? (int) $filters['guests'] : null, cheapestFirst: true);
        } elseif ($sort === 'price_high') {
            $query->orderByPackagePrice(isset($filters['guests']) ? (int) $filters['guests'] : null, cheapestFirst: false);
        } else {
            // Guests (§6): suppliers whose packages fit come before those without guest data.
            if (isset($filters['guests'])) {
                $categoryId = empty($filters['category']) ? null : SupplierCategory::query()->where('slug', $filters['category'])->value('id');
                $query->orderByRaw('CASE WHEN '.Supplier::guestsMatchSql($categoryId).' THEN 0 ELSE 1 END', [(int) $filters['guests'], (int) $filters['guests']]);
            }
            $search?->orderByRelevance($query); // BR-091
            SearchQuery::orderByFairness($query);
        }

        // The page is chosen first and the card counts are read for its suppliers only: in one query, MySQL counted
        // the photos, saves and views of every match before it kept the first 12.
        $page = $query->paginate((int) ($filters['per_page'] ?? 12), ['suppliers.id'])->withQueryString();
        $cards = Supplier::query()->whereKey($page->modelKeys())->withPublicCard()->get()->keyBy('id');

        // Search insights (WP-3.5, WP-9.8): first page only, never the next pages of the same search.
        $log = $logged && $page->currentPage() === 1 ? SearchLog::record('suppliers', $filters, fn () => $page->total(), $search, $started) : null;

        return PublicSupplierResource::collection($page->setCollection($page->getCollection()->map(fn (Supplier $s) => $cards->get($s->id))->filter()->values()))
            ->additional($search === null ? [] : ['meta' => ['search' => app(SearchGuide::class)->describe($search, $log, $page->total())]]);
    }
}
