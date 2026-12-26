<?php

namespace App\Http\Requests\Supplier;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/**
 * PUT body for one category's details (WP-2.12): `category` (slug) and `values` (attribute key => value).
 * Which keys, options and types are allowed is checked by SupplierAttributeService against the database.
 */
class ReplaceAttributesRequest extends FormRequest
{
    public function authorize(): bool
    {
        // Non-members get 404 before any validation detail is returned.
        Gate::authorize('update', $this->route('supplier'));

        return true;
    }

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
