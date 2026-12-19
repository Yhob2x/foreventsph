<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Base for admin taxonomy writes: only users with `taxonomy.manage` (admin, super_admin).
 * The route also carries `can:taxonomy.manage`; this is the second, request-level check.
 */
abstract class TaxonomyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('taxonomy.manage') ?? false;
    }

    protected function prepareForValidation(): void
    {
        $trimmed = [];
        foreach (['name', 'slug', 'description', 'icon_key'] as $field) {
            if (is_string($this->input($field))) {
                $trimmed[$field] = trim($this->input($field));
            }
        }
        if (isset($trimmed['slug'])) {
            $trimmed['slug'] = strtolower($trimmed['slug']);
        }
        if (($trimmed['description'] ?? null) === '') {
            $trimmed['description'] = null;
        }
        $this->merge($trimmed);
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.required' => 'Enter a name.',
            'slug.regex' => 'Use lowercase letters, numbers and single hyphens only, for example event-styling.',
            'slug.unique' => 'This URL name is already used. Choose another one.',
            'icon_key.regex' => 'Use a Lucide icon name in lowercase with hyphens, for example flower-2.',
        ];
    }
}
