<?php

namespace App\Http\Requests\Admin;

use Closure;
use Illuminate\Database\Query\Builder;
use Illuminate\Validation\Rule;

/** Adding a guide, or changing one: a PATCH may send only what changes. The address (slug) is fixed after creation. */
class EventGuideRequest extends TaxonomyRequest
{
    public const LINKS = ['event_type' => 'event_types', 'category' => 'supplier_categories', 'location' => 'locations'];

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $need = $this->isMethod('POST') ? ['required'] : ['sometimes', 'required'];
        $rules = [
            'title' => [...$need, 'string', 'min:5', 'max:120'],
            'summary' => [...$need, 'string', 'min:20', 'max:300'],
            'body' => [...$need, 'string', 'min:100', 'max:20000', $this->fits(...)],
            'published' => ['sometimes', 'boolean'],
        ];
        foreach (self::LINKS as $field => $table) {
            $rules[$field] = ['sometimes', 'nullable', 'string', Rule::exists($table, 'slug')->where(fn (Builder $q) => $q->where('is_active', true))];
        }

        return $rules;
    }

    /** The column holds 65,535 bytes, and a letter can take up to four. */
    private function fits(string $attribute, mixed $value, Closure $fail): void
    {
        if (is_string($value) && strlen($value) > 65000) {
            $fail('This text is too long. Shorten it.');
        }
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'title.required' => 'Enter a title.',
            'summary.required' => 'Enter a short summary.',
            'summary.min' => 'Write at least 20 characters, so people know what the guide is about.',
            'body.required' => 'Write the guide.',
            'body.min' => 'Write at least 100 characters.',
            'event_type.exists' => 'Choose an active event type.',
            'category.exists' => 'Choose an active category.',
            'location.exists' => 'Choose a place that is open.',
        ];
    }
}
