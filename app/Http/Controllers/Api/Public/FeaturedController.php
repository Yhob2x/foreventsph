<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\FeaturedPlacement;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Services\Billing\FeaturedPlacementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;

/** Labeled featured businesses for the top of a supplier search (WP-4.4). Separate from organic results. */
class FeaturedController extends Controller
{
    public function __invoke(Request $request, FeaturedPlacementService $featured): JsonResponse
    {
        $data = $request->validate([
            'category' => ['sometimes', 'string', 'max:160'],
            'location' => ['sometimes', 'string', 'max:160'],
            'q' => ['sometimes', 'string', 'min:2', 'max:100'],
            'exact' => ['sometimes', 'boolean'],
        ]);
        $category = isset($data['category']) ? SupplierCategory::query()->where('slug', $data['category'])->where('is_active', true)->first() : null;
        $location = isset($data['location']) ? Location::query()->where('slug', $data['location'])->where('is_active', true)->first() : null;
        if ((isset($data['category']) && $category === null) || (isset($data['location']) && $location === null)) {
            return response()->json(['data' => []]);
        }
        $placements = $featured->live($category, $location);
        $suppliers = Supplier::query()->whereKey($placements->pluck('supplier_id'))->publiclyEligible()
            // A paid place never shows on a search its business does not match (WP-9.8).
            ->matchingDiscovery(Arr::only($data, ['q', 'exact']))->withPublicCard()->get()->keyBy('id');

        return response()->json(['data' => $placements->filter(fn (FeaturedPlacement $p) => $suppliers->has($p->supplier_id))->map(fn (FeaturedPlacement $p) => [
            'label' => $p->label->value,
            'supplier' => (new PublicSupplierResource($suppliers[$p->supplier_id]))->resolve($request),
        ])->values()]);
    }
}
