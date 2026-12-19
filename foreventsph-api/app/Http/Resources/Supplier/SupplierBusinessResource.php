<?php

namespace App\Http\Resources\Supplier;

use App\Models\Supplier;
use App\Services\Suppliers\ProfileCompleteness;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The full business profile for its own members. Internal fields (status_reason, internal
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
        $this->resource->loadMissing(['baseLocation', 'categories', 'serviceAreas.parent', 'eventTypes']);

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
            'status' => $this->status->value,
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
                ]),
            'service_areas' => $this->serviceAreas->sortBy('name')->values()->map(fn ($location) => [
                'slug' => $location->slug,
                'name' => $location->name,
                'type' => $location->type->value,
                'province' => $location->parent?->name,
                'is_active' => $location->is_active,
            ]),
            'event_types' => $this->eventTypes->sortBy('sort_order')->values()->map(fn ($eventType) => [
                'slug' => $eventType->slug,
                'name' => $eventType->name,
            ]),
            'completeness' => app(ProfileCompleteness::class)->evaluate($this->resource),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
