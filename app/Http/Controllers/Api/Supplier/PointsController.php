<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Services\Suppliers\SupplierPoints;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Gate;

/** The supplier's private points and weekly streak (owner decision 2026-12-24). Members only; 404 for anyone else. */
class PointsController extends Controller
{
    public function __invoke(Supplier $supplier, SupplierPoints $points): JsonResponse
    {
        Gate::authorize('view', $supplier);
        // Idempotent, so the card is current without waiting for the nightly run; at most every 5 minutes, so reloading
        // the dashboard cannot hammer it.
        if (Cache::add('supplier-points-award:'.$supplier->id, true, now()->addMinutes(5))) {
            $points->award($supplier);
        }

        return response()->json(['data' => $points->summary($supplier)]);
    }
}
