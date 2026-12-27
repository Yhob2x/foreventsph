<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Http\Requests\Supplier\PortfolioAlbumRequest;
use App\Http\Resources\Supplier\PortfolioAlbumResource;
use App\Models\Supplier;
use App\Services\Suppliers\PortfolioAlbumService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/** Event albums (WP-2.10) under supplier/businesses/{supplier}; non-members get 404 (SupplierPolicy). */
class PortfolioAlbumController extends Controller
{
    public function __construct(private readonly PortfolioAlbumService $albums) {}

    public function index(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $albums = $supplier->portfolioAlbums()->withCount('items')
            ->with(['eventType', 'location', 'category', 'service', 'coverItem', 'tagOptions.attribute'])
            ->orderBy('sort_order')->orderBy('id')->get();

        return response()->json(['data' => PortfolioAlbumResource::collection($albums)]);
    }

    public function store(PortfolioAlbumRequest $request, Supplier $supplier): JsonResponse
    {
        $album = $this->albums->create($supplier, $request->user(), $request->albumAttributes(), $request->tags());

        return response()->json(['data' => new PortfolioAlbumResource($album)], 201);
    }

    public function update(PortfolioAlbumRequest $request, Supplier $supplier, string $album): JsonResponse
    {
        $record = $supplier->portfolioAlbums()->where('ulid', $album)->firstOrFail();
        $cover = $request->has('cover') ? $request->validated('cover') : false;
        $updated = $this->albums->update($supplier, $record, $request->user(), $request->albumAttributes(), $cover, $request->tags());

        return response()->json(['data' => new PortfolioAlbumResource($updated)]);
    }

    public function reorder(Request $request, Supplier $supplier): Response
    {
        Gate::authorize('update', $supplier);
        $data = $request->validate([
            'albums' => ['required', 'array', 'min:1', 'max:'.PortfolioAlbumService::MAX_ALBUMS],
            'albums.*' => ['required', 'string', 'size:26', 'distinct'],
        ]);
        $this->albums->reorder($supplier, $request->user(), $data['albums']);

        return response()->noContent();
    }

    public function destroy(Request $request, Supplier $supplier, string $album): Response
    {
        Gate::authorize('update', $supplier);
        $record = $supplier->portfolioAlbums()->where('ulid', $album)->firstOrFail();
        $this->albums->delete($supplier, $record, $request->user());

        return response()->noContent();
    }
}
