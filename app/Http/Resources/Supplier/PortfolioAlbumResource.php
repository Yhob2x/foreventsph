<?php

namespace App\Http\Resources\Supplier;

use App\Models\PortfolioAlbum;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A supplier's own album, for the portfolio manager. Ids are ulids or slugs, never row ids. */
class PortfolioAlbumResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var PortfolioAlbum $album */
        $album = $this->resource;
        $album->loadMissing(['eventType', 'location', 'category', 'service', 'coverItem', 'tagOptions.attribute']);
        if (! array_key_exists('items_count', $album->getAttributes())) {
            $album->loadCount('items');
        }

        return [
            'id' => $album->ulid,
            'title' => $album->title,
            'description' => $album->description,
            'event_type' => $album->eventType?->slug,
            'location' => $album->location?->slug,
            'event_month' => $album->event_month?->format('Y-m'),
            'category' => $album->category?->slug,
            'service' => $album->service?->ulid,
            'cover' => $album->coverItem?->ulid,
            'layout' => $album->layout->value,
            // `attribute-key:option-key`, the same form the album form sends (WP-2.13).
            'tags' => $album->tagOptions->map(fn ($option) => $option->attribute->key.':'.$option->key)->values(),
            'visibility' => $album->visibility->value,
            'sort_order' => $album->sort_order,
            'items_count' => (int) $album->items_count,
        ];
    }
}
