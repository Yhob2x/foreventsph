<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\CollaboratorStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\PortfolioAlbumCollaborator;
use App\Models\Supplier;
use App\Services\Suppliers\AlbumCollaboratorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/**
 * Credited supplier side of event collaborators (WP-2.17): the invitations and credits of this business, and
 * accept, decline or leave. Members of the credited business only; nothing here edits the owner's album.
 */
class CollaborationController extends Controller
{
    public function __construct(private readonly AlbumCollaboratorService $service) {}

    public function index(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $rows = PortfolioAlbumCollaborator::query()->where('supplier_id', $supplier->id)
            ->whereIn('status', [CollaboratorStatus::Pending, CollaboratorStatus::Accepted])
            ->whereHas('album', fn ($q) => $q->whereHas('supplier'))
            ->with(['album.supplier.logo', 'album.coverItem.mediaAsset', 'category'])
            ->latest('id')->get();
        $public = Supplier::query()->publiclyEligible()->whereKey($rows->pluck('album.supplier_id'))->pluck('id');

        return response()->json(['data' => $rows->map(fn (PortfolioAlbumCollaborator $row) => [
            'id' => $row->ulid,
            'status' => $row->status->value,
            'role' => $row->roleName(),
            'album' => [
                'title' => $row->album->title,
                'cover_url' => PublicSupplierResource::publicMediaUrl($row->album->coverItem?->mediaAsset),
                // The profile scrolls to the album that holds this photo. Null while the owner's profile is not public.
                'url' => $public->contains($row->album->supplier_id)
                    ? "/suppliers/{$row->album->supplier->slug}".($row->album->coverItem === null ? '' : "#photo-{$row->album->coverItem->ulid}") : null,
            ],
            'owner' => [
                'name' => $row->album->supplier->name,
                'slug' => $row->album->supplier->slug,
                'logo_url' => PublicSupplierResource::publicMediaUrl($row->album->supplier->logo),
            ],
        ])->values()]);
    }

    public function respond(Request $request, Supplier $supplier, string $collaborator, string $action): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $row = PortfolioAlbumCollaborator::query()->where('supplier_id', $supplier->id)->where('ulid', $collaborator)
            ->whereHas('album')->firstOrFail();
        $row = $this->service->respond($supplier, $row, $request->user(), $action);

        return response()->json(['data' => ['id' => $row->ulid, 'status' => $row->status->value]]);
    }
}
