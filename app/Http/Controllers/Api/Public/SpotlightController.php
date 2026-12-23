<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\EditorialPick;
use App\Models\Supplier;
use App\Services\Suppliers\EditorialSpotlightService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Editor's picks for the Home suppliers view (recognition audit R-3). Labeled, apart from organic and paid lists. */
class SpotlightController extends Controller
{
    public function __invoke(Request $request, EditorialSpotlightService $spotlight): JsonResponse
    {
        $picks = $spotlight->live();
        $suppliers = Supplier::query()->whereKey($picks->pluck('supplier_id'))->publiclyEligible()->withPublicCard()->get()->keyBy('id');

        return response()->json(['data' => $picks->filter(fn (EditorialPick $p) => $suppliers->has($p->supplier_id))->map(fn (EditorialPick $p) => [
            'kind' => $p->kind->value,
            'label' => $p->kind->label(),
            'supplier' => (new PublicSupplierResource($suppliers[$p->supplier_id]))->resolve($request),
        ])->values()]);
    }
}
