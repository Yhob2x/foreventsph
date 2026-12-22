<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Http\Requests\Supplier\ReplaceAttributesRequest;
use App\Models\Supplier;
use App\Services\Suppliers\SupplierAttributeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

/** "Details for {category}" in the profile editor (WP-2.12). Members only (SupplierPolicy; others 404). */
class AttributeController extends Controller
{
    public function __construct(private readonly SupplierAttributeService $attributes) {}

    public function show(Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);

        return response()->json(['data' => $this->attributes->forEditor($supplier)]);
    }

    public function update(ReplaceAttributesRequest $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $this->attributes->replace($supplier, $request->user(), $request->validated('category'), $request->validated('values') ?? []);

        return response()->json(['data' => $this->attributes->forEditor($supplier)]);
    }
}
