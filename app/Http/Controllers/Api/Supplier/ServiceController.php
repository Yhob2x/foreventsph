<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\PriceUnit;
use App\Http\Controllers\Controller;
use App\Http\Resources\Supplier\SupplierServiceResource;
use App\Models\Supplier;
use App\Services\Suppliers\SupplierOfferingService;
use App\Support\Money\MoneyAmount;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ServiceController extends Controller
{
    public function __construct(
        private readonly SupplierOfferingService $offerings,
    ) {}

    public function index(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $items = $supplier->services()->with('category')->orderBy('sort_order')->orderBy('name')->get();

        return response()->json(['data' => SupplierServiceResource::collection($items)]);
    }

    public function store(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $data = $request->validate([
            'category' => ['required', 'string', 'max:160'],
            'name' => ['required', 'string', 'min:2', 'max:150'],
            'description' => ['nullable', 'string', 'max:5000'],
            'price_from' => ['nullable', 'string', 'numeric', 'decimal:0,2', 'min:0', 'max:9999999999.99'],
            'price_to' => ['nullable', 'string', 'numeric', 'decimal:0,2', 'min:0', 'max:9999999999.99'],
            'price_unit' => ['nullable', Rule::enum(PriceUnit::class)],
            // Category details (WP-2.13, §5.4): contents checked against the row's category by SupplierOfferingService.
            'specs' => ['sometimes', 'nullable', 'array', 'max:30'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (isset($data['price_to']) && ! isset($data['price_from'])) {
            throw ValidationException::withMessages(['price_from' => 'Enter a starting price when a highest price is provided.']);
        }
        if (isset($data['price_from'], $data['price_to']) && MoneyAmount::compare($data['price_to'], $data['price_from']) < 0) {
            throw ValidationException::withMessages(['price_to' => 'The highest price must be greater than or equal to the starting price.']);
        }
        if (isset($data['price_unit']) && ! isset($data['price_from'])) {
            throw ValidationException::withMessages(['price_unit' => 'Add a price before choosing a price unit.']);
        }

        $service = $this->offerings->createService($supplier, $request->user(), $data);

        return response()->json(['data' => new SupplierServiceResource($service)], 201);
    }

    public function reorder(Request $request, Supplier $supplier): Response
    {
        Gate::authorize('update', $supplier);
        $data = $request->validate([
            'services' => ['required', 'array', 'min:1', 'max:'.SupplierOfferingService::MAX_OFFERINGS],
            'services.*' => ['required', 'string', 'size:26', 'distinct'],
        ]);
        $this->offerings->reorder($supplier, $request->user(), 'services', $data['services']);

        return response()->noContent();
    }

    public function update(Request $request, Supplier $supplier, string $service): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $item = $supplier->services()->where('ulid', $service)->firstOrFail();
        $data = $request->validate([
            'category' => ['sometimes', 'string', 'max:160'],
            'name' => ['sometimes', 'required', 'string', 'min:2', 'max:150'],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'price_from' => ['sometimes', 'nullable', 'string', 'numeric', 'decimal:0,2', 'min:0', 'max:9999999999.99'],
            'price_to' => ['sometimes', 'nullable', 'string', 'numeric', 'decimal:0,2', 'min:0', 'max:9999999999.99'],
            'price_unit' => ['sometimes', 'nullable', Rule::enum(PriceUnit::class)],
            // Category details (WP-2.13, §5.4): contents checked against the row's category by SupplierOfferingService.
            'specs' => ['sometimes', 'nullable', 'array', 'max:30'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $from = array_key_exists('price_from', $data) ? $data['price_from'] : $item->price_from;
        $to = array_key_exists('price_to', $data) ? $data['price_to'] : $item->price_to;
        if ($to !== null && ($from === null || MoneyAmount::compare((string) $to, (string) $from) < 0)) {
            throw ValidationException::withMessages(['price_to' => 'The highest price must be greater than or equal to the starting price.']);
        }
        $priceUnit = array_key_exists('price_unit', $data) ? $data['price_unit'] : $item->price_unit?->value;
        if ($priceUnit !== null && $from === null) {
            throw ValidationException::withMessages(['price_unit' => 'Add a price before choosing a price unit.']);
        }

        $updated = $this->offerings->updateService($supplier, $item, $request->user(), $data);

        return response()->json(['data' => new SupplierServiceResource($updated)]);
    }

    public function destroy(Request $request, Supplier $supplier, string $service): Response
    {
        Gate::authorize('update', $supplier);
        $item = $supplier->services()->where('ulid', $service)->firstOrFail();
        $this->offerings->deleteService($supplier, $item, $request->user());

        return response()->noContent();
    }
}
