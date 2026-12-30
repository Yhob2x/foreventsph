<?php

namespace App\Http\Resources\Supplier;

use App\Models\SupplierPackage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin SupplierPackage */
class SupplierPackageResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $this->loadMissing(['category', 'service', 'fullEventType', 'album', 'supplier']);

        return [
            'id' => $this->ulid,
            'name' => $this->name,
            'description' => $this->description,
            'category' => $this->category === null ? null : [
                'slug' => $this->category->slug,
                'name' => $this->category->name,
            ],
            'service' => $this->service === null ? null : [
                'id' => $this->service->ulid,
                'name' => $this->service->name,
            ],
            'full_event' => $this->fullEventType === null ? null : ['slug' => $this->fullEventType->slug, 'name' => $this->fullEventType->name],
            'album' => $this->album === null ? null : ['id' => $this->album->ulid, 'title' => $this->album->title],
            // What a full event package still lacks for the Full packages page.
            'missing' => $this->resource->missingForFullPackages(),
            'price_type' => $this->price_type->value,
            'price_from' => $this->price_from,
            'price_to' => $this->price_to,
            'price_unit' => $this->price_unit?->value,
            'price_basis' => $this->resource->priceBasis(),
            'min_guests' => $this->min_guests,
            'max_guests' => $this->max_guests,
            'inclusions' => $this->inclusions ?? [],
            'specs' => $this->specs ?: null,
            'details' => ['price_basis' => $this->details['price_basis'] ?? null] + $this->resource->publicDetails(),
            // Suppliers asked who did not answer: customers do not see the package before that (BR-380).
            'waiting_for' => $this->resource->unansweredCount(),
            'is_active' => $this->is_active,
            // An admin took it offline (WP-9.33).
            'removed' => $this->removed_at !== null,
            'sort_order' => $this->sort_order,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
