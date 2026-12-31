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
use Illuminate\Support\Facades\DB;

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
     * A new public photo for each category, so category chips need no feed request each. No two categories share one
     * while there are others: a business in three categories would give all three the same picture.
     * Only which photo is remembered, since finding it reads every public photo. The photo itself is checked on each
     * request, so one that is no longer public never shows; its chip has no picture until the cache expires.
     *
     * @param  Collection<int, SupplierCategory>  $categories
     */
    private function addThumbnails(Collection $categories): void
    {
        $chosen = Cache::remember('category-thumbnails', now()->addMinutes(5), fn (): array => $this->chooseThumbnails($categories->modelKeys()));
        $items = PortfolioItem::query()->publiclyVisible()->with('mediaAsset')->findMany(array_unique($chosen))->keyBy('id');

        foreach ($categories as $category) {
            $variants = $items->get($chosen[$category->id] ?? null)?->mediaAsset?->publicVariants() ?? [];
            $category->setAttribute('thumbnail_url', $variants['thumb']['url'] ?? $variants['card']['url'] ?? null);
        }
    }

    /**
     * @param  list<int>  $categoryIds
     * @return array<int, int> photo id by category id
     */
    private function chooseThumbnails(array $categoryIds): array
    {
        $photos = PortfolioItem::query()->publiclyVisible()
            ->where('item_type', PortfolioItemType::Image)
            ->join('supplier_category_assignments', 'supplier_category_assignments.supplier_id', '=', 'portfolio_items.supplier_id')
            ->whereIntegerInRaw('supplier_category_assignments.supplier_category_id', $categoryIds)
            ->select('portfolio_items.id', 'supplier_category_assignments.supplier_category_id AS category_id')
            // The newest photo of every album first, then their second newest: photos of one album look alike.
            ->selectRaw('ROW_NUMBER() OVER (PARTITION BY supplier_category_assignments.supplier_category_id, COALESCE(portfolio_items.portfolio_album_id, -portfolio_items.id) ORDER BY portfolio_items.id DESC) AS turn');
        $ranked = DB::query()->fromSub($photos, 'photos')->select('id', 'category_id')
            ->selectRaw('ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY turn, id DESC) AS place');

        $chosen = [];
        // As many photos as there are categories always leave a free one. Those with the fewest photos choose first.
        DB::query()->fromSub($ranked, 'ranked')->where('place', '<=', count($categoryIds))
            ->orderBy('place')->get()->groupBy('category_id')->sortBy(fn ($own) => $own->count())
            ->each(function ($own, $category) use (&$chosen): void {
                $ids = $own->pluck('id');
                $chosen[$category] = $ids->first(fn ($id) => ! in_array($id, $chosen, true)) ?? $ids->first();
            });

        return $chosen;
    }
}
