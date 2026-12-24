<?php

namespace App\Http\Controllers\Api\Taxonomy;

use App\Enums\PortfolioItemType;
use App\Http\Controllers\Controller;
use App\Http\Resources\Taxonomy\CategoryResource;
use App\Models\PortfolioItem;
use App\Models\SupplierCategory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Cache;

/** Public categories (M03). Inactive categories are invisible. */
class CategoryController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        $categories = SupplierCategory::query()
            ->active()
            ->orderBy('name')
            ->withCount(['suppliers as published_suppliers_count' => fn (Builder $q) => $q->publiclyEligible()])
            ->get();
        $this->addThumbnails($categories);

        return CategoryResource::collection($categories);
    }

    /**
     * A category page exists only when at least one supplier can be shown on it,
     * so search engines never index an empty category (MASTER_BLUEPRINT §19).
     */
    public function show(SupplierCategory $category): CategoryResource
    {
        abort_unless($category->is_active, 404);

        $category->loadCount(['suppliers as published_suppliers_count' => fn (Builder $q) => $q->publiclyEligible()]);
        abort_if($category->published_suppliers_count === 0, 404);
        $category->load(['categoryAttributes' => fn ($q) => $q->where('is_active', true)->where('is_filterable', true)
            // Album tags too (WP-2.13): photos on the Work tab, suppliers with a tagged album on the Suppliers tab.
            ->whereIn('scope', ['supplier', 'album'])->with(['options' => fn ($o) => $o->where('is_active', true)])]);

        return new CategoryResource($category);
    }

    /**
     * The photo the feed shows first in each category (its newest public one), so category chips need no feed request each.
     * Only which photo is remembered, since finding it reads every public photo. The photo itself is checked on each
     * request, so one that is no longer public never shows; its chip has no picture until the cache expires.
     *
     * @param  Collection<int, SupplierCategory>  $categories
     */
    private function addThumbnails(Collection $categories): void
    {
        $newest = Cache::remember('category-thumbnails', now()->addMinutes(5), fn (): array => PortfolioItem::query()
            ->publiclyVisible()
            ->where('item_type', PortfolioItemType::Image)
            ->join('supplier_category_assignments', 'supplier_category_assignments.supplier_id', '=', 'portfolio_items.supplier_id')
            ->groupBy('supplier_category_assignments.supplier_category_id')
            ->selectRaw('supplier_category_assignments.supplier_category_id AS category_id, MAX(portfolio_items.id) AS item_id')
            ->toBase()->pluck('item_id', 'category_id')->all());
        $items = PortfolioItem::query()->publiclyVisible()->with('mediaAsset')->findMany(array_unique($newest))->keyBy('id');

        foreach ($categories as $category) {
            $variants = $items->get($newest[$category->id] ?? null)?->mediaAsset?->publicVariants() ?? [];
            $category->setAttribute('thumbnail_url', $variants['thumb']['url'] ?? $variants['card']['url'] ?? null);
        }
    }
}
