<?php

namespace App\Http\Resources\Taxonomy;

use App\Models\SupplierCategory;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public category. Supplier counts are real counts of publicly eligible suppliers, never estimates.
 *
 * @mixin SupplierCategory
 */
class CategoryResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'slug' => $this->slug,
            'name' => $this->name,
            'description' => $this->description,
            'icon_key' => $this->icon_key,
            'published_supplier_count' => (int) ($this->published_suppliers_count ?? 0),
            'presentation' => $this->presentation?->value ?? 'gallery',
            // List only: a small photo for the category chips.
            'thumbnail_url' => $this->whenHas('thumbnail_url'),
            // Category page only (WP-2.12, §6): the guests filter and the filterable details with active options.
            'guest_filter' => $this->when($this->relationLoaded('categoryAttributes'), fn () => $this->offersGuestFilter()),
            'filters' => $this->whenLoaded('categoryAttributes', fn () => $this->categoryAttributes->map(fn ($attribute) => [
                'key' => $attribute->key,
                'label' => $attribute->label,
                'value_type' => $attribute->value_type->value,
                'options' => $attribute->options->map(fn ($option) => ['key' => $option->key, 'label' => $option->label])->values(),
            ])->values()),
        ];
    }
}
