<?php

namespace App\Http\Controllers\Api\Taxonomy;

use App\Http\Controllers\Controller;
use App\Http\Resources\Taxonomy\CategoryResource;
use App\Models\SupplierCategory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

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
}
