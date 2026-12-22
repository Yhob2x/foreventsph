<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\MediaCollection;
use App\Http\Controllers\Controller;
use App\Http\Requests\Supplier\StoreSupplierImageRequest;
use App\Http\Resources\Supplier\SupplierBusinessResource;
use App\Models\Supplier;
use App\Policies\SupplierPolicy;
use App\Services\Suppliers\PortfolioService;
use Illuminate\Support\Facades\Gate;

/** Replaces a business's logo or cover image (route default `collection`). */
class BusinessImageController extends Controller
{
    public function __invoke(StoreSupplierImageRequest $request, Supplier $supplier, PortfolioService $images, SupplierPolicy $policy, string $collection): SupplierBusinessResource
    {
        Gate::authorize('update', $supplier);
        $supplier = $images->replaceBusinessImage($supplier, $request->user(), $request->file('image'), MediaCollection::from($collection));

        return (new SupplierBusinessResource($supplier))->forRole($policy->role($request->user(), $supplier)?->value);
    }
}
