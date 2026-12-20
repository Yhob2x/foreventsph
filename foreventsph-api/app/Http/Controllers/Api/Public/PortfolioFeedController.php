<?php

namespace App\Http\Controllers\Api\Public;

use App\Enums\MediaProcessingStatus;
use App\Http\Controllers\Controller;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;

/**
 * Behance-style discovery feed (ADR-0005, WP-1.15): visible, approved, processed portfolio photos
 * of publicly eligible suppliers, newest first. Organic order only; no counts are exposed.
 */
class PortfolioFeedController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'category' => ['sometimes', 'string', 'max:160'],
            // Comma-separated slugs: the signed-in user's "For you" interests (WP-2.1).
            'categories' => ['sometimes', 'string', 'max:2000'],
            // "More Like This" in the photo viewer leaves out the supplier being viewed (WP-2.2).
            'exclude_supplier' => ['sometimes', 'string', 'max:160'],
            // Home search and Filter panel (WP-2.2b): same rules as GET /suppliers; a photo matches when its supplier does.
            'q' => ['sometimes', 'string', 'min:2', 'max:100'],
            'location' => ['sometimes', 'string', 'max:160'],
            'event' => ['sometimes', 'string', 'max:160'],
            'max_price' => ['sometimes', 'numeric', 'min:0', 'max:9999999999.99'],
            'verified' => ['sometimes', 'boolean'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:48'],
            'cursor' => ['sometimes', 'string', 'max:500'],
        ]);

        $page = PortfolioItem::query()
            ->where('visibility', 'visible')
            ->where('moderation_status', 'approved')
            ->whereHas('mediaAsset', fn (Builder $q) => $q->where('processing_status', MediaProcessingStatus::Ready)->where('visibility', 'public'))
            ->whereHas('supplier', function (Builder $q) use ($filters) {
                $q->publiclyEligible()->matchingDiscovery(Arr::only($filters, ['q', 'location', 'event', 'max_price', 'verified']));
                if (! empty($filters['exclude_supplier'])) {
                    $q->where('slug', '!=', $filters['exclude_supplier']);
                }
                $slugs = ! empty($filters['category'])
                    ? [$filters['category']]
                    : array_slice(array_filter(explode(',', $filters['categories'] ?? '')), 0, 20);
                if ($slugs !== []) {
                    $q->whereHas('categories', fn (Builder $c) => $c
                        ->whereIn('supplier_categories.slug', $slugs)->where('supplier_categories.is_active', true));
                }
            })
            ->with([
                'mediaAsset',
                'supplier' => fn ($q) => $q->with([
                    'categories' => fn ($c) => $c->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order'),
                ]),
            ])
            ->orderByDesc('id')
            ->cursorPaginate((int) ($filters['per_page'] ?? 24));

        $data = collect($page->items())->map(function (PortfolioItem $item): ?array {
            $variants = $item->mediaAsset?->variants ?? [];
            $card = $variants['card'] ?? null;
            $large = $variants['large'] ?? $card;
            if (! is_array($card) || ! isset($card['path'])) {
                return null;
            }
            /** @var Supplier $supplier */
            $supplier = $item->supplier;
            $category = $supplier->categories->first();

            return [
                'id' => $item->ulid,
                'caption' => $item->caption,
                'alt_text' => $item->alt_text,
                'image' => [
                    'url' => Storage::disk($card['disk'] ?? 'public')->url($card['path']),
                    'width' => $card['width'] ?? null,
                    'height' => $card['height'] ?? null,
                    'large_url' => Storage::disk($large['disk'] ?? 'public')->url($large['path']),
                ],
                'supplier' => [
                    'slug' => $supplier->slug,
                    'name' => $supplier->name,
                    'category' => $category ? ['slug' => $category->slug, 'name' => $category->name] : null,
                ],
            ];
        })->filter()->values();

        return response()->json([
            'data' => $data,
            'meta' => ['next_cursor' => $page->nextCursor()?->encode(), 'per_page' => $page->perPage()],
        ]);
    }
}
