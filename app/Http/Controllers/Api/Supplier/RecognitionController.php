<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Services\Suppliers\SupplierRecognition;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

/** The supplier's level, what the next one needs, and badges earned (recognition audit R-1). Members only (D-3). */
class RecognitionController extends Controller
{
    public function __invoke(Supplier $supplier, SupplierRecognition $recognition): JsonResponse
    {
        Gate::authorize('view', $supplier);

        return response()->json(['data' => [...$recognition->level($supplier), 'badges' => $recognition->badges($supplier)]]);
    }
}
