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
        ];
    }
}
