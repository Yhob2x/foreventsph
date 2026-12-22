<?php

namespace App\Http\Requests\Admin;

use App\Enums\CategoryAttributeValueType;
use Illuminate\Validation\Rule;

/**
 * Create (POST) or edit (PATCH) a category detail (WP-2.12). `key` and `value_type` are set once, on
 * creation: stored values and shared filter links depend on them. Only the `supplier` scope is used now.
 */
class CategoryAttributeRequest extends TaxonomyRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        $creating = $this->isMethod('POST');
        $category = $this->route('category');

        return array_filter([
            'key' => $creating ? ['nullable', 'string', 'max:64', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/',
                Rule::unique('category_attributes', 'key')->where('supplier_category_id', $category?->id)] : null,
            'label' => [$creating ? 'required' : 'sometimes', 'required', 'string', 'min:2', 'max:100'],
            'scope' => $creating ? ['sometimes', Rule::in(['supplier'])] : null,
            'value_type' => $creating ? ['required', Rule::enum(CategoryAttributeValueType::class)] : null,
            'unit' => ['sometimes', 'nullable', 'string', 'max:16'],
            'is_filterable' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:100000'],
        ]);
    }

    protected function prepareForValidation(): void
    {
        $trimmed = [];
        foreach (['key', 'label', 'unit'] as $field) {
            if (is_string($this->input($field))) {
                $trimmed[$field] = trim($this->input($field)) === '' ? null : trim($this->input($field));
            }
        }
        if (isset($trimmed['key'])) {
            $trimmed['key'] = strtolower($trimmed['key']);
        }
        $this->merge($trimmed);
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'label.required' => 'Enter a label.',
            'key.regex' => 'Use lowercase letters, numbers and single hyphens only, for example service-style.',
            'key.unique' => 'This category already has a detail with this key.',
            'scope.in' => 'Only supplier details can be added for now.',
        ];
    }
}
