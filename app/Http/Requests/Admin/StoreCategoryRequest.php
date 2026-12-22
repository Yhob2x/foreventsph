<?php

namespace App\Http\Requests\Admin;

use App\Enums\CategoryPresentation;
use Illuminate\Validation\Rule;

class StoreCategoryRequest extends TaxonomyRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'slug' => ['nullable', 'string', 'max:120', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', 'unique:supplier_categories,slug'],
            'description' => ['nullable', 'string', 'max:1000'],
            'icon_key' => ['nullable', 'string', 'max:64', 'regex:/^[a-z0-9-]+$/'],
            'presentation' => ['sometimes', Rule::enum(CategoryPresentation::class)],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:100000'],
        ];
    }
}
