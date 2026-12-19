<?php

namespace App\Http\Resources\Taxonomy;

use App\Models\EventType;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin EventType */
class AdminEventTypeResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'slug' => $this->slug,
            'name' => $this->name,
            'is_active' => $this->is_active,
            'sort_order' => $this->sort_order,
            'supplier_count' => (int) ($this->suppliers_count ?? 0),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
