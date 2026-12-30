<?php

namespace App\Http\Resources\Supplier;

use App\Enums\ModerationStatus;
use App\Enums\PortfolioItemVisibility;
use App\Models\PortfolioItem;
use App\Support\Media\VideoLink;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;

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
            'image' => (object) $this->ownerVariants(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }

    /**
     * Public variants, plus short-lived signed addresses for the owner's own hidden photos, whose files sit
     * on the private disk. Photos an admin removed show no picture here, as before.
     *
     * @return array<string, array<string, mixed>>
     */
    private function ownerVariants(): array
    {
        $variants = $this->mediaAsset?->publicVariants() ?? [];
        if ($this->visibility !== PortfolioItemVisibility::Hidden || $this->moderation_status === ModerationStatus::Removed) {
            return $variants;
        }
        foreach ($this->mediaAsset?->variants ?? [] as $name => $variant) {
            if (is_array($variant) && isset($variant['path']) && ($variant['disk'] ?? 'public') === 'local') {
                $variants[$name] = ['url' => Storage::disk('local')->temporaryUrl($variant['path'], now()->addHour())] + Arr::except($variant, 'drive_id');
            }
        }

        return $variants;
    }
}
