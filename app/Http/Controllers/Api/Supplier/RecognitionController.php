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

        // Badges not earned yet, with their rule as the way to earn them. "New on foreventsPh" is left out: it cannot be
        // worked toward. A badge an admin removed is in neither list.
        $toEarn = [];
        foreach ($recognition->badgeStates($supplier) as $key => $state) {
            if (! $state['earned'] && $key !== 'newcomer') {
                $toEarn[] = ['key' => $key, 'label' => $state['label'], 'description' => $state['description']];
            }
        }

        return response()->json(['data' => [
            ...$recognition->level($supplier),
            'levels' => array_values(array_column(SupplierRecognition::LEVELS, 'name')),
            'badges' => $recognition->badges($supplier),
            'to_earn' => $toEarn,
        ]]);
    }
}
