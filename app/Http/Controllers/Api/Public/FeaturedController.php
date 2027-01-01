<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\FeaturedPlacement;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Services\Billing\FeaturedPlacementService;
use App\Support\Discovery\AttributeFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;

/** Labeled featured businesses for the top of a supplier search (WP-4.4). Separate from organic results. */
class FeaturedController extends Controller
{
    public function __invoke(Request $request, FeaturedPlacementService $featured): JsonResponse
    {
        $data = $request->validate([
            ...SupplierDiscoveryController::filterRules(),
        ]);
        $details = AttributeFilter::parse($data['attr'] ?? null, $data['category'] ?? null);
        $category = isset($data['category']) ? SupplierCategory::query()->where('slug', $data['category'])->where('is_active', true)->first() : null;
        $location = isset($data['location']) ? Location::query()->where('slug', $data['location'])->where('is_active', true)->first() : null;
        if ((isset($data['category']) && $category === null) || (isset($data['location']) && $location === null)) {
            return response()->json(['data' => []]);
        }
        // A paid place never shows a business the customer's own filters leave out.
        $placements = $featured->live($category, $location, Arr::except($data, ['category', 'location', 'attr']) + ['attributes' => $details['supplier'], 'album_attributes' => $details['album']]);
        $suppliers = Supplier::query()->whereKey($placements->pluck('supplier_id'))->publiclyEligible()
            ->withPublicCard()->withAvailabilityOn($data['date'] ?? null)->get()->keyBy('id');

        return response()->json(['data' => $placements->filter(fn (FeaturedPlacement $p) => $suppliers->has($p->supplier_id))->map(fn (FeaturedPlacement $p) => [
            'label' => $p->label->value,
            'place' => $p->ulid,
            'supplier' => (new PublicSupplierResource($suppliers[$p->supplier_id]))->resolve($request),
        ])->values()]);
    }
}
