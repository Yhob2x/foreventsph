<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Http\Requests\Supplier\ReplaceSelectionRequest;
use App\Http\Resources\Supplier\SupplierBusinessResource;
use App\Models\Supplier;
use App\Policies\SupplierPolicy;
use App\Services\Suppliers\SupplierProfileService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

/** PUT replacements of categories, service areas and event types (M09). */
class BusinessSelectionController extends Controller
{
    public function __construct(
        private readonly SupplierProfileService $profiles,
        private readonly SupplierPolicy $policy,
    ) {}

    public function __invoke(ReplaceSelectionRequest $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('update', $supplier);

        $user = $request->user();
        match ($request->field()) {
            'categories' => $this->profiles->replaceCategories($supplier, $user, $request->slugs()),
            'service_areas' => $this->profiles->replaceServiceAreas($supplier, $user, $request->slugs()),
            'event_types' => $this->profiles->replaceEventTypes($supplier, $user, $request->slugs()),
        };

        return (new SupplierBusinessResource($supplier->refresh()))
            ->forRole($this->policy->role($user, $supplier)?->value)
            ->response();
    }
}
