<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\CollaboratorStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\PortfolioAlbumCollaborator;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Services\Suppliers\AlbumCollaboratorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Album owner side of event collaborators (WP-2.17) under supplier/businesses/{supplier}: list, invite and
 * remove credits, and search suppliers to credit. Members of the owner business only (SupplierPolicy, 404).
 */
class AlbumCollaboratorController extends Controller
{
    public function __construct(private readonly AlbumCollaboratorService $service) {}

    public function index(Request $request, Supplier $supplier, string $album): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $record = $supplier->portfolioAlbums()->where('ulid', $album)->firstOrFail();
        $rows = $record->collaborators()->where('status', '!=', CollaboratorStatus::Removed)
            ->with(['supplier.logo', 'category'])->orderBy('id')->get();

        return response()->json(['data' => $rows->map(fn ($row) => self::row($row))->values()]);
    }

    public function store(Request $request, Supplier $supplier, string $album): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $record = $supplier->portfolioAlbums()->where('ulid', $album)->firstOrFail();
        $data = $request->validate([
            'supplier' => ['required', 'string', 'size:26'],
            'category' => ['nullable', 'string', 'max:160'],
            'role' => ['nullable', 'string', 'max:60'],
        ]);
        $guest = Supplier::query()->where('ulid', $data['supplier'])->first()
            ?? throw ValidationException::withMessages(['supplier' => 'Choose a supplier from the search results.']);
        $categoryId = isset($data['category'])
            ? SupplierCategory::query()->where('slug', $data['category'])->where('is_active', true)->value('id')
                ?? throw ValidationException::withMessages(['category' => 'Choose an active category.'])
            : null;
        $row = $this->service->invite($supplier, $record, $request->user(), $guest, $categoryId, isset($data['role']) ? trim($data['role']) ?: null : null);

        return response()->json(['data' => self::row($row->load(['supplier.logo', 'category']))], 201);
    }

    public function destroy(Request $request, Supplier $supplier, string $album, string $collaborator): Response
    {
        Gate::authorize('update', $supplier);
        $record = $supplier->portfolioAlbums()->where('ulid', $album)->firstOrFail();
        $row = $record->collaborators()->where('ulid', $collaborator)->firstOrFail();
        $this->service->remove($supplier, $row, $request->user());

        return response()->noContent();
    }

    /** Publicly eligible suppliers to credit, never the business itself; public card fields only. */
    public function search(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $data = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:160'],
        ]);
        $q = trim($data['q'] ?? '');
        $found = Supplier::query()->publiclyEligible()->whereKeyNot($supplier->getKey())
            ->when($q !== '', fn ($query) => $query->where('name', 'like', '%'.addcslashes($q, '%_\\').'%'))
            ->when(! empty($data['category']), fn ($query) => $query->whereHas('categories', fn ($c) => $c->where('slug', $data['category'])))
            ->with(['logo', 'categories' => fn ($c) => $c->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order'), 'baseLocation'])
            ->orderBy('name')->limit(20)->get();

        return response()->json(['data' => $found->map(fn (Supplier $s) => [
            'id' => $s->ulid,
            'name' => $s->name,
            'logo_url' => PublicSupplierResource::publicMediaUrl($s->logo),
            'category' => ($c = $s->categories->first()) ? ['slug' => $c->slug, 'name' => $c->name] : null,
            'location' => $s->baseLocation?->name,
        ])->values()]);
    }

    /** @return array<string, mixed> */
    public static function row(PortfolioAlbumCollaborator $row): array
    {
        return [
            'id' => $row->ulid,
            'status' => $row->status->value,
            'role' => $row->roleName(),
            'supplier' => [
                'id' => $row->supplier->ulid,
                'name' => $row->supplier->name,
                'slug' => $row->supplier->slug,
                'logo_url' => PublicSupplierResource::publicMediaUrl($row->supplier->logo),
            ],
            'responded_at' => $row->responded_at?->toIso8601String(),
        ];
    }
}
