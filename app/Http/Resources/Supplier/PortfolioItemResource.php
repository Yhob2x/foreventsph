<?php

namespace App\Http\Resources\Supplier;

use App\Models\PortfolioItem;
use App\Support\Media\VideoLink;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin PortfolioItem */
class PortfolioItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $this->loadMissing(['mediaAsset', 'album']);
        $video = VideoLink::parse($this->external_video_url);

        return [
            'id' => $this->ulid,
            'type' => $this->item_type->value,
            'video' => $video,
            'album' => $this->album?->ulid,
            'caption' => $this->caption,
            'alt_text' => $this->alt_text,
            'visibility' => $this->visibility->value,
            'moderation_status' => $this->moderation_status->value,
            'sort_order' => $this->sort_order,
            'processing_status' => $this->mediaAsset?->processing_status?->value,
            'size_bytes' => (int) ($this->mediaAsset?->size_bytes ?? 0),
            'image' => (object) ($this->mediaAsset?->publicVariants() ?? []),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
