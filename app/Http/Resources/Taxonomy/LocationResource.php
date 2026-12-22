<?php

namespace App\Http\Resources\Taxonomy;

use App\Models\Location;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Location */
class LocationResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'slug' => $this->slug,
            'name' => $this->name,
            'type' => $this->type->value,
            'psgc_code' => $this->psgc_code,
            'parent' => $this->whenLoaded('parent', fn () => $this->parent === null ? null : [
                'slug' => $this->parent->slug,
                'name' => $this->parent->name,
            ]),
        ];
    }
}
