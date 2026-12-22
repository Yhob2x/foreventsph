<?php

namespace App\Http\Requests\Supplier;

use Illuminate\Foundation\Http\FormRequest;

/**
 * PUT body for one category's details (WP-2.12): `category` (slug) and `values` (attribute key => value).
 * Which keys, options and types are allowed is checked by SupplierAttributeService against the database.
 */
class ReplaceAttributesRequest extends FormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'category' => ['required', 'string', 'max:160'],
            'values' => ['present', 'array', 'max:20'],
            'values.*' => ['nullable'],
        ];
    }
}
