<?php

namespace App\Http\Controllers\Api\Public;

use App\Enums\MediaProcessingStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\Location;
use App\Models\SearchLog;
use App\Models\Supplier;
use App\Models\SupplierAvailabilityDate;
use App\Models\SupplierCategory;
use App\Services\Discovery\SearchGuide;
use App\Support\Discovery\AttributeFilter;
use App\Support\Discovery\SearchQuery;
use App\Support\LocalDate;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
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
            // Leaves out suppliers who marked this date as unavailable (BR-097), unless `availability` asks otherwise.
            'date' => ['bail', 'sometimes', 'string', 'date_format:Y-m-d', 'after_or_equal:'.LocalDate::today()],
            'availability' => ['sometimes', Rule::in(['available', 'limited', 'all'])],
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
        ])->loadPublicCounts()->loadExists(['availabilityDates as has_calendar' => fn ($q) => $q->where('availability_date', '>=', LocalDate::today())])->loadMax(['packages as guest_capacity' => Supplier::mainCategoryPackages(...)], 'max_guests');

        return new PublicSupplierResource($supplier);
    }

    /** What the business said about one date (BR-097); `not_set` when it said nothing. Never its notes. */
    public function availability(Request $request, Supplier $supplier): JsonResponse
    {
        abort_unless(Supplier::query()->whereKey($supplier->getKey())->publiclyEligible()->exists(), 404);
        $date = $request->validate(['date' => ['bail', 'required', 'string', 'date_format:Y-m-d']])['date'];

        return response()->json(['data' => ['date' => $date, 'status' => $supplier->availabilityDates()->where('availability_date', $date)->first()->status->value ?? 'not_set']]);
    }

    /**
     * The dates of one month a business said something about, from today on (WP-9.51): the status only, never notes, and
     * never how many bookings it has.
     */
    public function calendar(Request $request, Supplier $supplier): JsonResponse
    {
        abort_unless(Supplier::query()->whereKey($supplier->getKey())->publiclyEligible()->exists(), 404);
        $month = $request->validate(['month' => ['bail', 'required', 'string', 'date_format:Y-m']])['month'];

        return response()->json(['data' => $supplier->availabilityDates()
            ->whereBetween('availability_date', [max("{$month}-01", LocalDate::today()), Carbon::parse("{$month}-01")->endOfMonth()->toDateString()])
            ->orderBy('availability_date')->get(['availability_date', 'status'])
            ->map(fn (SupplierAvailabilityDate $day) => ['date' => $day->availability_date, 'status' => $day->status->value])]);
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
            if (isset($filters['date'])) {
                $query->orderByAvailability($filters['date']);
            }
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
        $cards = Supplier::query()->whereKey($page->modelKeys())->withPublicCard()->withAvailabilityOn($filters['date'] ?? null)->get()->keyBy('id');

        // Search insights (WP-3.5, WP-9.8): first page only, never the next pages of the same search.
        $log = $logged && $page->currentPage() === 1 ? SearchLog::record('suppliers', $filters, fn () => $page->total(), $search, $started) : null;

        return PublicSupplierResource::collection($page->setCollection($page->getCollection()->map(fn (Supplier $s) => $cards->get($s->id))->filter()->values()))
            ->additional($search === null ? [] : ['meta' => ['search' => app(SearchGuide::class)->describe($search, $log, $page->total())]]);
    }
}
