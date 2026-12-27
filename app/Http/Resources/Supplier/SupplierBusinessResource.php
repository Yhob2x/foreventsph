<?php

namespace App\Http\Resources\Supplier;

use App\Models\MediaAsset;
use App\Models\Supplier;
use App\Services\Moderation\ModerationActionService;
use App\Services\Suppliers\ProfileCompleteness;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

/**
 * The full business profile for its own members. Internal fields (status_reason: a report's note may be in it, internal
 * scores other than completeness, created_by) are never included.
 *
 * @mixin Supplier
 */
class SupplierBusinessResource extends JsonResource
{
    private ?string $memberRole = null;

    public function forRole(?string $role): static
    {
        $this->memberRole = $role;

        return $this;
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $this->resource->loadMissing(['logo', 'cover', 'baseLocation', 'categories', 'allServiceAreas.parent', 'eventTypes']);

        return [
            'id' => $this->ulid,
            'slug' => $this->slug,
            'name' => $this->name,
            'tagline' => $this->tagline,
            'description' => $this->description,
            'base_location' => $this->baseLocation === null ? null : [
                'slug' => $this->baseLocation->slug,
                'name' => $this->baseLocation->name,
            ],
            'address_line' => $this->address_line,
            'show_address' => $this->show_address,
            'public_email' => $this->public_email,
            'public_phone' => $this->public_phone,
            'facebook_url' => $this->facebook_url,
            'instagram_url' => $this->instagram_url,
            'tiktok_url' => $this->tiktok_url,
            'website_url' => $this->website_url,
            'years_in_business' => $this->years_in_business,
            'logo' => $this->image($this->logo),
            'cover' => $this->image($this->cover),
            'status' => $this->status->value,
            'paused' => $this->paused_at !== null,
            'verification_status' => $this->verification_status->value,
            'role' => $this->memberRole,
            'categories' => $this->categories
                ->sortBy(fn ($category) => $category->pivot->sort_order)
                ->values()
                ->map(fn ($category) => [
                    'slug' => $category->slug,
                    'name' => $category->name,
                    'is_primary' => (bool) $category->pivot->is_primary,
                    'is_active' => $category->is_active,
                    'presentation' => $category->presentation?->value ?? 'gallery',
                ]),
            'service_areas' => $this->allServiceAreas->sortBy('name')->values()->map(fn ($location) => [
                'slug' => $location->slug,
                'name' => $location->name,
                'type' => $location->type->value,
                'province' => $location->parent?->name,
                'is_active' => $location->is_active,
                'hidden_by_plan' => (bool) $location->pivot->hidden_by_plan,
            ]),
            'event_types' => $this->eventTypes->sortBy('sort_order')->values()->map(fn ($eventType) => [
                'slug' => $eventType->slug,
                'name' => $eventType->name,
            ]),
            'completeness' => app(ProfileCompleteness::class)->evaluate($this->resource),
            // Decisions against the business that apply now, with the reason (BR-316).
            'decisions' => app(ModerationActionService::class)->forSupplier($this->resource),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    /** @return array{processing_status: string, url: ?string}|null */
    private function image(?MediaAsset $asset): ?array
    {
        if ($asset === null) {
            return null;
        }
        $variant = $asset->variants['card'] ?? null;

        return [
            'processing_status' => $asset->processing_status->value,
            'url' => is_array($variant) ? Storage::disk($variant['disk'] ?? 'public')->url($variant['path']) : null,
        ];
    }
}
