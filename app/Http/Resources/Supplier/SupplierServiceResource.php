<?php

namespace App\Http\Resources\Supplier;

use App\Models\SupplierService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin SupplierService */
class SupplierServiceResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $this->loadMissing('category');

        return [
            'id' => $this->ulid,
            'name' => $this->name,
            'description' => $this->description,
            'category' => $this->category === null ? null : [
                'slug' => $this->category->slug,
                'name' => $this->category->name,
            ],
            'price_from' => $this->price_from,
            'price_to' => $this->price_to,
            'price_unit' => $this->price_unit?->value,
            'specs' => $this->specs ?: null,
            'is_active' => $this->is_active,
            // An admin took it offline (WP-9.33).
            'removed' => $this->removed_at !== null,
            'sort_order' => $this->sort_order,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
