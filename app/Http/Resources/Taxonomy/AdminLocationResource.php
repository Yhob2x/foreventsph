<?php

namespace App\Http\Resources\Taxonomy;

use App\Models\Location;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Location */
class AdminLocationResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'slug' => $this->slug,
            'name' => $this->name,
            'type' => $this->type->value,
            'psgc_code' => $this->psgc_code,
            'psgc_release' => $this->psgc_release,
            'parent' => $this->parent === null ? null : ['slug' => $this->parent->slug, 'name' => $this->parent->name],
            'is_active' => $this->is_active,
            'sort_order' => $this->sort_order,
            'supplier_count' => (int) ($this->suppliers_count ?? 0),
            // Published suppliers that go offline when this is hidden; hiding an inactive one changes nothing.
            'offline_if_hidden_count' => $this->is_active ? (int) ($this->suppliers_only_here_count ?? 0) : 0,
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
