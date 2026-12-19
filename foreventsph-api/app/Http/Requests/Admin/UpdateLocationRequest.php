<?php

namespace App\Http\Requests\Admin;

/**
 * Locations come only from the official PSGC import (Negros only, MASTER_BLUEPRINT §1.3), so
 * admins may switch them on or off and reorder them, but not rename, re-code or add places.
 */
class UpdateLocationRequest extends TaxonomyRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:100000'],
        ];
    }
}
