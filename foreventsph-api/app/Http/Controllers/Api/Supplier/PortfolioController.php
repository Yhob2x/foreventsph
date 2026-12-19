<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Http\Resources\Supplier\PortfolioItemResource;
use App\Models\Supplier;
use App\Services\Suppliers\PortfolioService;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class PortfolioController extends Controller
{
    public function __construct(private readonly PortfolioService $portfolio) {}

    public function index(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $items = $supplier->portfolioItems()->with('mediaAsset')->orderBy('sort_order')->orderBy('id')->get();

        return response()->json(['data' => PortfolioItemResource::collection($items)]);
    }

    public function store(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $data = $request->validate([
            'image' => [
                'required',
                'file',
                'image',
                'mimes:jpeg,jpg,png,webp',
                'mimetypes:image/jpeg,image/png,image/webp',
                'max:10240',
                'dimensions:max_width=8000,max_height=8000',
                function (string $attribute, mixed $value, Closure $fail): void {
                    $dimensions = @getimagesize($value->getRealPath());
                    if ($dimensions === false || ($dimensions[0] * $dimensions[1]) > 24_000_000) {
                        $fail('The image must not exceed 24 megapixels.');
                    }
                },
            ],
            'caption' => ['nullable', 'string', 'max:300'],
            'alt_text' => ['nullable', 'string', 'max:300'],
            'rights_attested' => ['required', 'accepted'],
        ]);

        $item = $this->portfolio->upload(
            $supplier,
            $request->user(),
            $data['image'],
            $data['caption'] ?? null,
            $data['alt_text'] ?? null,
        );

        return response()->json(['data' => new PortfolioItemResource($item)], 201);
    }

    public function update(Request $request, Supplier $supplier, string $item): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $record = $supplier->portfolioItems()->where('ulid', $item)->firstOrFail();
        $data = $request->validate([
            'caption' => ['sometimes', 'nullable', 'string', 'max:300'],
            'alt_text' => ['sometimes', 'nullable', 'string', 'max:300'],
            'visibility' => ['sometimes', Rule::in(['visible', 'hidden'])],
        ]);

        return response()->json([
            'data' => new PortfolioItemResource($this->portfolio->update($supplier, $record, $request->user(), $data)),
        ]);
    }

    public function reorder(Request $request, Supplier $supplier): Response
    {
        Gate::authorize('update', $supplier);
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*' => ['required', 'string', 'size:26', 'distinct'],
        ]);
        $this->portfolio->reorder($supplier, $request->user(), $data['items']);

        return response()->noContent();
    }

    public function destroy(Request $request, Supplier $supplier, string $item): Response
    {
        Gate::authorize('update', $supplier);
        $record = $supplier->portfolioItems()->where('ulid', $item)->firstOrFail();
        $this->portfolio->delete($supplier, $record, $request->user());

        return response()->noContent();
    }
}
