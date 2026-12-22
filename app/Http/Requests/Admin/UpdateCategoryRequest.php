<?php

namespace App\Http\Requests\Admin;

use App\Enums\CategoryPresentation;
use Illuminate\Validation\Rule;

/** The slug is fixed after creation: it is part of public URLs (UI_UX_GUIDELINES §18). */
class UpdateCategoryRequest extends TaxonomyRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'min:2', 'max:100'],
            'description' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'icon_key' => ['sometimes', 'nullable', 'string', 'max:64', 'regex:/^[a-z0-9-]+$/'],
            'presentation' => ['sometimes', Rule::enum(CategoryPresentation::class)],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:100000'],
        ];
    }
}
