<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

/** OD-15 matching limits (WP-3.1). Whole numbers in sane ranges; both required. */
class UpdateMatchingSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // the route requires `settings.manage`
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'suppliers_per_category' => ['required', 'integer', 'min:1', 'max:50'],
            'monthly_lead_cap' => ['required', 'integer', 'min:1', 'max:500'],
        ];
    }
}
