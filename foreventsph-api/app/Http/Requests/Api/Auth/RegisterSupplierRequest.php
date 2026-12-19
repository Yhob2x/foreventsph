<?php

namespace App\Http\Requests\Api\Auth;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

/**
 * Supplier self-registration (REQ-M08-01, REQ-M08-05). Roles are never read from input:
 * only `account_type` is accepted, and in Phase 1 only `supplier` (customer accounts are Phase 2).
 */
class RegisterSupplierRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'email' => is_string($this->email) ? mb_strtolower(trim($this->email)) : $this->email,
            'name' => is_string($this->name) ? trim($this->name) : $this->name,
            'business_name' => is_string($this->business_name) ? trim($this->business_name) : $this->business_name,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'account_type' => ['required', 'string', 'in:supplier'],
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'email' => ['required', 'string', 'email:rfc', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'confirmed', Password::defaults()],
            'business_name' => ['required', 'string', 'min:2', 'max:150'],
            'accept_terms' => ['accepted'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'account_type.in' => 'Only supplier accounts can be created right now.',
            'email.unique' => 'An account with this email already exists. Sign in or reset your password.',
            'accept_terms.accepted' => 'Please agree to the Terms of Use and Privacy Notice.',
        ];
    }
}
