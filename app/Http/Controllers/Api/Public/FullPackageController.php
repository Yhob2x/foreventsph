<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\Supplier;
use App\Models\SupplierPackage;
use App\Support\Media\ImageSrcset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Full packages (WP-8.2): packages of verified businesses that cover a whole event. Paid plans do not change the order. */
class FullPackageController extends Controller
{
    /** Packages of one business that keep their normal place; the rest follow after everyone else's. */
    public const PER_SUPPLIER = 2;

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'event_type' => ['nullable', 'string', 'max:160'],
            'location' => ['nullable', 'string', 'max:160'],
            'max_price' => ['nullable', 'numeric', 'min:0', 'max:9999999999.99'],
            'guests' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'page' => ['nullable', 'integer', 'min:1', 'max:1000'],
        ]);

        $matching = SupplierPackage::query()->listedFullEvent()
            ->select('supplier_packages.*')->selectRaw('ROW_NUMBER() OVER (PARTITION BY supplier_id ORDER BY id DESC) AS supplier_rank')
            ->when($filters['event_type'] ?? null, fn ($q, string $slug) => $q->whereHas('fullEventType', fn ($e) => $e->where('slug', $slug)))
            ->when($filters['location'] ?? null, fn ($q, string $slug) => $q->whereIn('supplier_id', Supplier::query()->matchingDiscovery(['location' => $slug])->select('suppliers.id')))
            // A package without a price says "price on request": it cannot answer "up to".
            ->when(isset($filters['max_price']), fn ($q) => $q->whereRaw("price_from * (CASE WHEN price_unit = 'per_head' THEN CAST(? AS DECIMAL(10,0)) ELSE 1 END) <= CAST(? AS DECIMAL(14,2))", [$filters['guests'] ?? 1, $filters['max_price']]))
            ->when($filters['guests'] ?? null, fn ($q, $guests) => $q
                ->where(fn ($g) => $g->whereNull('min_guests')->orWhere('min_guests', '<=', $guests))
                ->where(fn ($g) => $g->whereNull('max_guests')->orWhere('max_guests', '>=', $guests)));

        $page = SupplierPackage::query()->fromSub($matching, 'supplier_packages')
            ->orderByRaw('CASE WHEN supplier_rank <= '.self::PER_SUPPLIER.' THEN 0 ELSE 1 END')->orderByDesc('id')
            ->with(['fullEventType', 'service', 'supplier.logo', 'supplier.baseLocation', 'album.coverItem.mediaAsset', 'album.publicPhotos.mediaAsset', 'album.publicCollaborators'])
            ->paginate(12);

        return response()->json([
            'data' => $page->getCollection()->map($this->card(...))->all(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    /** @return array<string, mixed> */
    private function card(SupplierPackage $package): array
    {
        $album = $package->album;
        $cover = $album->publicPhotos->firstWhere('id', $album->cover_portfolio_item_id) ?? $album->publicPhotos->first();

        return [
            'id' => $package->ulid,
            'name' => $package->name,
            'event_type' => ['slug' => $package->fullEventType->slug, 'name' => $package->fullEventType->name],
            'price_type' => $package->price_type->value,
            'price_from' => $package->price_from,
            'price_to' => $package->price_to,
            'price_basis' => $package->priceBasis(),
            'min_guests' => $package->min_guests,
            'max_guests' => $package->max_guests,
            'inclusions' => $package->inclusions ?? [],
            'cover' => ['url' => PublicSupplierResource::publicMediaUrl($cover->mediaAsset), 'srcset' => ImageSrcset::from($cover->mediaAsset->variants), 'alt_text' => $cover->alt_text],
            'supplier' => [
                'slug' => $package->supplier->slug,
                'name' => $package->supplier->name,
                'logo_url' => PublicSupplierResource::publicMediaUrl($package->supplier->logo),
                'town' => $package->supplier->baseLocation?->name,
            ],
            'team' => PublicSupplierResource::collaborators($album->publicCollaborators),
        ];
    }
}
