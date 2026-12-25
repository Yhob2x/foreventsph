<?php

namespace App\Http\Controllers\Api\Public;

use App\Enums\MediaProcessingStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\Location;
use App\Models\SearchLog;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Support\Discovery\AttributeFilter;
use App\Support\Discovery\SearchIntent;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SupplierDiscoveryController extends Controller
{
    /** `most_viewed` (WP-3.5, BR-096/BR-271): `views_30d`, refreshed nightly by `suppliers:refresh-views`. */
    private const SORTS = ['relevance', 'newest', 'price_low', 'price_high', 'most_viewed'];

    public function index(Request $request)
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'string', 'min:2', 'max:100'],
            'category' => ['sometimes', 'string', 'max:160'],
            'location' => ['sometimes', 'string', 'max:160'],
            'event' => ['sometimes', 'string', 'max:160'],
            'max_price' => ['sometimes', 'numeric', 'min:0', 'max:9999999999.99'],
            'verified' => ['sometimes', 'boolean'],
            'guests' => ['sometimes', 'integer', 'min:1', 'max:65535'],
            'attr' => ['sometimes', 'string', 'max:500'],
            'sort' => ['sometimes', Rule::in(self::SORTS)],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);

        $results = $this->results($filters);
        // Admin search insights (WP-3.5): first page only, never the next pages of the same search.
        if ((int) ($filters['page'] ?? 1) === 1) {
            SearchLog::record('suppliers', $filters, fn () => $results->resource->total());
        }

        return $results;
    }

    public function byCategory(Request $request, SupplierCategory $category)
    {
        abort_unless($category->is_active, 404);
        $filters = $request->validate([
            'q' => ['sometimes', 'string', 'min:2', 'max:100'],
            'location' => ['sometimes', 'string', 'max:160'],
            'event' => ['sometimes', 'string', 'max:160'],
            'max_price' => ['sometimes', 'numeric', 'min:0', 'max:9999999999.99'],
            'verified' => ['sometimes', 'boolean'],
            'guests' => ['sometimes', 'integer', 'min:1', 'max:65535'],
            'attr' => ['sometimes', 'string', 'max:500'],
            'sort' => ['sometimes', Rule::in(self::SORTS)],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);
        $filters['category'] = $category->slug;

        return $this->results($filters);
    }

    public function byLocation(Request $request, Location $location)
    {
        abort_unless($location->is_active, 404);
        $filters = $request->validate([
            'q' => ['sometimes', 'string', 'min:2', 'max:100'],
            'category' => ['sometimes', 'string', 'max:160'],
            'event' => ['sometimes', 'string', 'max:160'],
            'max_price' => ['sometimes', 'numeric', 'min:0', 'max:9999999999.99'],
            'verified' => ['sometimes', 'boolean'],
            'guests' => ['sometimes', 'integer', 'min:1', 'max:65535'],
            'attr' => ['sometimes', 'string', 'max:500'],
            'sort' => ['sometimes', Rule::in(self::SORTS)],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);
        $filters['location'] = $location->slug;

        return $this->results($filters);
    }

    public function show(Supplier $supplier): PublicSupplierResource
    {
        abort_unless(Supplier::query()->whereKey($supplier->getKey())->publiclyEligible()->exists(), 404);

        $supplier->load([
            'baseLocation' => fn ($q) => $q->where('locations.is_active', true)->with('parent'),
            'categories' => fn ($q) => $q->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order'),
            'eventTypes' => fn ($q) => $q->where('event_types.is_active', true)->orderBy('event_types.name'),
            'serviceAreas' => fn ($q) => $q->where('locations.is_active', true)->orderBy('locations.name')->with('parent'),
            'services' => fn ($q) => $q->where('is_active', true)->whereHas('category', fn ($category) => $category->where('is_active', true))
                ->orderBy('sort_order')->orderBy('name')->with(['category' => fn ($category) => $category->where('is_active', true)]),
            'packages' => fn ($q) => $q->where('is_active', true)->orderBy('sort_order')->orderBy('name')->with([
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

    private function results(array $filters)
    {
        $query = Supplier::query()->publiclyEligible();

        // Category details need exactly one category (WP-2.12, §6).
        $parsed = AttributeFilter::parse($filters['attr'] ?? null, $filters['category'] ?? null);
        $filters['attributes'] = $parsed['supplier'];
        // Album tags on the supplier list: suppliers with a visible album carrying the tag (WP-2.13).
        $filters['album_attributes'] = $parsed['album'];
        $query->matchingDiscovery($filters);

        $term = trim((string) ($filters['q'] ?? ''));
        $sort = $filters['sort'] ?? 'relevance';
        if ($sort === 'newest') {
            $query->orderByDesc('published_at')->orderByDesc('id');
        } elseif ($sort === 'most_viewed') {
            $query->orderByDesc('views_30d')->orderBy('id');
        } elseif ($sort === 'price_low') {
            $query->orderByRaw('CASE WHEN min_package_price IS NULL THEN 1 ELSE 0 END')
                ->orderBy('min_package_price')->orderBy('name');
        } elseif ($sort === 'price_high') {
            $query->orderByRaw('CASE WHEN min_package_price IS NULL THEN 1 ELSE 0 END')
                ->orderByDesc('min_package_price')->orderBy('name');
        } else {
            // Guests (§6): suppliers whose packages fit come before those without guest data.
            if (isset($filters['guests'])) {
                $categoryId = empty($filters['category']) ? null : SupplierCategory::query()->where('slug', $filters['category'])->value('id');
                $query->orderByRaw('CASE WHEN '.Supplier::guestsMatchSql($categoryId).' THEN 0 ELSE 1 END', [(int) $filters['guests'], (int) $filters['guests']]);
            }
            // Text relevance (BR-091): a name that starts with the search, then the category it names.
            if ($term !== '') {
                $query->orderByRaw('CASE WHEN suppliers.name LIKE ? THEN 0 ELSE 1 END', [$term.'%']);
                if ($named = SearchIntent::parse($term)->categories) {
                    $query->orderByRaw('CASE WHEN EXISTS (SELECT 1 FROM supplier_category_assignments sca WHERE sca.supplier_id = suppliers.id AND sca.supplier_category_id IN ('.implode(',', array_fill(0, count($named), '?')).')) THEN 0 ELSE 1 END', $named);
                }
            }
            $query->orderByDesc('completeness_score')
                ->orderByRaw("CASE WHEN verification_status = 'verified' THEN 1 ELSE 0 END DESC")
                // §7.4 step 5: response rate is null until its sample reaches the minimum (BR-275). "No data" ranks
                // as a neutral 0.5 (WP-3.6; owner approved 2026-12-23), so a measured low rate
                // never outranks a new supplier; with no supplier over the minimum this line changes nothing.
                ->orderByRaw('COALESCE(response_rate, 0.5) DESC')
                ->orderByDesc('last_activity_at')->orderBy('name');
        }

        // The page is chosen first and the card counts are read for its suppliers only: in one query, MySQL counted
        // the photos, saves and views of every match before it kept the first 12.
        $page = $query->paginate((int) ($filters['per_page'] ?? 12), ['suppliers.id'])->withQueryString();
        $cards = Supplier::query()->whereKey($page->modelKeys())->withPublicCard()->get()->keyBy('id');

        return PublicSupplierResource::collection($page->setCollection($page->getCollection()->map(fn (Supplier $s) => $cards->get($s->id))->filter()->values()));
    }
}
