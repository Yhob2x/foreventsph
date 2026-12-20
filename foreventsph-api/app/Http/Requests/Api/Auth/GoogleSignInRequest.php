<?php

namespace App\Http\Requests\Api\Auth;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Supplier sign-in with a Google ID token (ADR-0004). business_name and accept_terms are only
 * needed the first time, when the account is created (REQ-M08-05). Roles are never read from input.
 */
class GoogleSignInRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->business_name)) {
            $this->merge(['business_name' => trim($this->business_name)]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'credential' => ['required', 'string', 'max:4096'],
            'business_name' => ['nullable', 'string', 'min:2', 'max:150'],
            'accept_terms' => ['nullable', 'boolean'],
        ];
    }
}
