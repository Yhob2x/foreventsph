<?php

namespace App\Http\Controllers\Api\Public;

use App\Enums\MediaProcessingStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class SupplierDiscoveryController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'string', 'min:2', 'max:100'],
            'category' => ['sometimes', 'string', 'max:160'],
            'location' => ['sometimes', 'string', 'max:160'],
            'event' => ['sometimes', 'string', 'max:160'],
            'max_price' => ['sometimes', 'numeric', 'min:0', 'max:9999999999.99'],
            'verified' => ['sometimes', 'boolean'],
            'sort' => ['sometimes', Rule::in(['relevance', 'newest', 'price_low', 'price_high'])],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);

        return $this->results($filters);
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
            'sort' => ['sometimes', Rule::in(['relevance', 'newest', 'price_low', 'price_high'])],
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
            'sort' => ['sometimes', Rule::in(['relevance', 'newest', 'price_low', 'price_high'])],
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
                'category' => fn ($category) => $category->where('is_active', true), 'service',
            ]),
            'portfolioItems' => fn ($q) => $q->where('visibility', 'visible')->where('moderation_status', 'approved')
                ->whereHas('mediaAsset', fn ($media) => $media->where('processing_status', MediaProcessingStatus::Ready)->where('visibility', 'public'))
                ->orderBy('sort_order')->with(['mediaAsset' => fn ($media) => $media->where('processing_status', MediaProcessingStatus::Ready)->where('visibility', 'public')]),
            'logo', 'cover',
        ]);

        return new PublicSupplierResource($supplier);
    }

    private function results(array $filters)
    {
        $query = Supplier::query()->publiclyEligible()->with([
            'baseLocation' => fn ($q) => $q->where('locations.is_active', true)->with('parent'),
            'categories' => fn ($q) => $q->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order'),
            'serviceAreas' => fn ($q) => $q->where('locations.is_active', true)->orderBy('locations.name')->with('parent'),
            'logo', 'cover',
        ])->withCount(['portfolioItems as public_portfolio_count' => fn ($q) => $q
            ->where('visibility', 'visible')->where('moderation_status', 'approved')
            ->whereHas('mediaAsset', fn ($media) => $media->where('processing_status', MediaProcessingStatus::Ready)->where('visibility', 'public'))]);

        if (! empty($filters['category'])) {
            $query->whereHas('categories', fn (Builder $q) => $q
                ->where('supplier_categories.slug', $filters['category'])->where('supplier_categories.is_active', true));
        }

        if (! empty($filters['location'])) {
            $location = Location::query()->active()->where('slug', $filters['location'])->first();
            if ($location === null) {
                $query->whereRaw('1 = 0');
            } else {
                $ids = [$location->id];
                if ($location->type->value === 'province') {
                    $ids = array_merge($ids, $location->children()->active()->pluck('id')->all());
                }
                $query->whereHas('serviceAreas', fn (Builder $q) => $q
                    ->whereIn('locations.id', $ids)->where('locations.is_active', true));
            }
        }

        if (! empty($filters['event'])) {
            $query->whereHas('eventTypes', fn (Builder $q) => $q
                ->where('event_types.slug', $filters['event'])->where('event_types.is_active', true));
        }

        if (isset($filters['verified'])) {
            if ($filters['verified']) {
                $query->where('verification_status', 'verified');
            } else {
                $query->where('verification_status', '!=', 'verified');
            }
        }

        if (isset($filters['max_price'])) {
            $max = $filters['max_price'];
            $query->where(fn (Builder $q) => $q->whereNull('min_package_price')->orWhere('min_package_price', '<=', $max));
        }

        $term = trim((string) ($filters['q'] ?? ''));
        $fullText = false;
        if ($term !== '') {
            if (DB::connection()->getDriverName() === 'mysql' && mb_strlen($term) >= 3) {
                $query->where(function (Builder $q) use ($term) {
                    $q->whereRaw('MATCH(suppliers.name, suppliers.tagline, suppliers.description) AGAINST (? IN NATURAL LANGUAGE MODE)', [$term])
                        ->orWhere('suppliers.name', 'like', $term.'%')
                        ->orWhereHas('services', fn (Builder $s) => $s->where('is_active', true)
                            ->whereRaw('MATCH(supplier_services.name, supplier_services.description) AGAINST (? IN NATURAL LANGUAGE MODE)', [$term]));
                });
                $query->select('suppliers.*')->selectRaw(
                    'MATCH(suppliers.name, suppliers.tagline, suppliers.description) AGAINST (? IN NATURAL LANGUAGE MODE) AS search_score',
                    [$term]
                );
                $fullText = true;
            } else {
                $like = '%'.$term.'%';
                $query->where(fn (Builder $q) => $q->where('suppliers.name', 'like', $like)
                    ->orWhere('suppliers.tagline', 'like', $like)
                    ->orWhere('suppliers.description', 'like', $like)
                    ->orWhereHas('services', fn (Builder $s) => $s->where('is_active', true)->where('name', 'like', $like)));
            }
        }

        $sort = $filters['sort'] ?? 'relevance';
        if ($sort === 'newest') {
            $query->orderByDesc('published_at')->orderByDesc('id');
        } elseif ($sort === 'price_low') {
            $query->orderByRaw('CASE WHEN min_package_price IS NULL THEN 1 ELSE 0 END')
                ->orderBy('min_package_price')->orderBy('name');
        } elseif ($sort === 'price_high') {
            $query->orderByRaw('CASE WHEN min_package_price IS NULL THEN 1 ELSE 0 END')
                ->orderByDesc('min_package_price')->orderBy('name');
        } else {
            if ($fullText) {
                $query->orderByDesc('search_score');
            }
            $query->orderByDesc('completeness_score')
                ->orderByRaw("CASE WHEN verification_status = 'verified' THEN 1 ELSE 0 END DESC")
                ->orderByDesc('last_activity_at')->orderBy('name');
        }

        return PublicSupplierResource::collection($query->paginate((int) ($filters['per_page'] ?? 12))->withQueryString());
    }
}
