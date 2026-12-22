<?php

namespace App\Http\Requests\Admin;

use Illuminate\Validation\Rule;

/** Create (POST) or edit (PATCH) a choice of a category detail (WP-2.12). The key is set once, on creation. */
class AttributeOptionRequest extends TaxonomyRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        $creating = $this->isMethod('POST');

        return array_filter([
            'key' => $creating ? ['nullable', 'string', 'max:64', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/',
                Rule::unique('category_attribute_options', 'key')->where('category_attribute_id', $this->route('categoryAttribute')?->id)] : null,
            'label' => [$creating ? 'required' : 'sometimes', 'required', 'string', 'min:1', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:100000'],
        ]);
    }

    protected function prepareForValidation(): void
    {
        $trimmed = [];
        foreach (['key', 'label'] as $field) {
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
            'key.regex' => 'Use lowercase letters, numbers and single hyphens only, for example air-conditioned.',
            'key.unique' => 'This detail already has a choice with this key.',
        ];
    }
}
