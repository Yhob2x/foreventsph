<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Admin email to suppliers (WP-2.7a). GET (recipient count) needs only the audience;
 * POST (send) also needs the subject and plain-text body. Authorization is the route's
 * `can:suppliers.moderate` middleware.
 */
class SupplierMessageRequest extends FormRequest
{
    public const AUDIENCES = ['all', 'verification_pending', 'verified', 'draft', 'supplier'];

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = [
            'audience' => ['required', Rule::in(self::AUDIENCES)],
            'supplier' => ['required_if:audience,supplier', 'nullable', 'string',
                Rule::exists('suppliers', 'ulid')->whereNull('deleted_at')],
            // Narrow a group: category served, and service area (a province includes its towns).
            'category' => ['nullable', 'string', Rule::exists('supplier_categories', 'slug')->where('is_active', true)],
            'location' => ['nullable', 'string', Rule::exists('locations', 'slug')->where('is_active', true)],
        ];

        if ($this->isMethod('post')) {
            $rules['subject'] = ['required', 'string', 'max:150'];
            $rules['body'] = ['required', 'string', 'max:5000'];
        }

        return $rules;
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'supplier.required_if' => 'Choose a supplier.',
            'supplier.exists' => 'That supplier no longer exists.',
        ];
    }
}
