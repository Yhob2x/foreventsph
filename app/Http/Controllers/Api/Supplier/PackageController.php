<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Http\Resources\Supplier\SupplierPackageResource;
use App\Models\Supplier;
use App\Services\Suppliers\SupplierOfferingService;
use App\Support\Money\MoneyAmount;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PackageController extends Controller
{
    private const MESSAGES = ['album.required_with' => 'Choose the album that shows an event like this.'];

    public function __construct(
        private readonly SupplierOfferingService $offerings,
    ) {}

    public function index(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $items = $supplier->packages()->with(['category', 'service', 'fullEventType', 'album', 'supplier'])->orderBy('sort_order')->orderBy('name')->get();

        return response()->json(['data' => SupplierPackageResource::collection($items)]);
    }

    public function store(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $data = $request->validate([
            'category' => ['nullable', 'string', 'max:160'],
            'service' => ['nullable', 'string', 'size:26'],
            // Full event package (WP-8.2): the event it covers, and the album with its photos and credited suppliers.
            'full_event' => ['nullable', 'string', 'max:160'],
            'album' => ['nullable', 'string', 'size:26', 'required_with:full_event'],
            'name' => ['required', 'string', 'min:2', 'max:150'],
            'description' => ['nullable', 'string', 'max:5000'],
            'price_type' => ['required', Rule::in(['fixed', 'starting_at', 'range', 'on_request'])],
            'price_from' => ['nullable', 'string', 'numeric', 'decimal:0,2', 'min:0', 'max:9999999999.99'],
            'price_to' => ['nullable', 'string', 'numeric', 'decimal:0,2', 'min:0', 'max:9999999999.99'],
            'min_guests' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'max_guests' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'inclusions' => ['nullable', 'array', 'max:30'],
            'inclusions.*' => ['required', 'string', 'min:1', 'max:120'],
            // Category details (WP-2.13, §5.4): contents checked against the row's category by SupplierOfferingService.
            'specs' => ['sometimes', 'nullable', 'array', 'max:30'],
            'is_active' => ['sometimes', 'boolean'],
        ], self::MESSAGES);
        $this->validatePackagePrice($data);

        $package = $this->offerings->createPackage($supplier, $request->user(), $data);

        return response()->json(['data' => new SupplierPackageResource($package)], 201);
    }

    public function update(Request $request, Supplier $supplier, string $package): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $item = $supplier->packages()->where('ulid', $package)->firstOrFail();
        $data = $request->validate([
            'category' => ['sometimes', 'nullable', 'string', 'max:160'],
            'service' => ['sometimes', 'nullable', 'string', 'size:26'],
            'full_event' => ['sometimes', 'nullable', 'string', 'max:160'],
            'album' => ['nullable', 'string', 'size:26', 'required_with:full_event'],
            'name' => ['sometimes', 'required', 'string', 'min:2', 'max:150'],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'price_type' => ['sometimes', 'required', Rule::in(['fixed', 'starting_at', 'range', 'on_request'])],
            'price_from' => ['sometimes', 'nullable', 'string', 'numeric', 'decimal:0,2', 'min:0', 'max:9999999999.99'],
            'price_to' => ['sometimes', 'nullable', 'string', 'numeric', 'decimal:0,2', 'min:0', 'max:9999999999.99'],
            'min_guests' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:65535'],
            'max_guests' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:65535'],
            'inclusions' => ['sometimes', 'nullable', 'array', 'max:30'],
            'inclusions.*' => ['required', 'string', 'min:1', 'max:120'],
            // Category details (WP-2.13, §5.4): contents checked against the row's category by SupplierOfferingService.
            'specs' => ['sometimes', 'nullable', 'array', 'max:30'],
            'is_active' => ['sometimes', 'boolean'],
        ], self::MESSAGES);
        $this->validatePackagePrice(array_merge([
            'price_type' => $data['price_type'] ?? $item->price_type->value,
            'price_from' => array_key_exists('price_from', $data) ? $data['price_from'] : $item->price_from,
            'price_to' => array_key_exists('price_to', $data) ? $data['price_to'] : $item->price_to,
            'min_guests' => array_key_exists('min_guests', $data) ? $data['min_guests'] : $item->min_guests,
            'max_guests' => array_key_exists('max_guests', $data) ? $data['max_guests'] : $item->max_guests,
        ], []));

        $updated = $this->offerings->updatePackage($supplier, $item, $request->user(), $data);

        return response()->json(['data' => new SupplierPackageResource($updated)]);
    }

    public function destroy(Request $request, Supplier $supplier, string $package): Response
    {
        Gate::authorize('update', $supplier);
        $item = $supplier->packages()->where('ulid', $package)->firstOrFail();
        $this->offerings->deletePackage($supplier, $item, $request->user());

        return response()->noContent();
    }

    /** @param array<string, mixed> $data */
    private function validatePackagePrice(array $data): void
    {
        $type = $data['price_type'];
        $from = $data['price_from'] ?? null;
        $to = $data['price_to'] ?? null;

        $errors = [];
        if (in_array($type, ['fixed', 'starting_at'], true) && $from === null) {
            $errors['price_from'][] = 'Enter a price, or choose Price on request.';
        }
        if ($type === 'range' && ($from === null || $to === null)) {
            $errors['price_from'][] = 'Enter both the starting and upper price for a range.';
        }
        if ($type === 'on_request' && ($from !== null || $to !== null)) {
            $errors['price_from'][] = 'Price on request must not include numeric prices.';
        }
        if ($type !== 'range' && $to !== null) {
            $errors['price_to'][] = 'Only a price range can have an upper price.';
        }
        if ($from !== null && $to !== null && MoneyAmount::compare((string) $to, (string) $from) < 0) {
            $errors['price_to'][] = 'The upper price must be greater than or equal to the starting price.';
        }
        if (($data['min_guests'] ?? null) !== null && ($data['max_guests'] ?? null) !== null && $data['max_guests'] < $data['min_guests']) {
            $errors['max_guests'][] = 'The maximum guest count must be greater than or equal to the minimum.';
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }
}
