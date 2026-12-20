<?php

namespace App\Http\Requests\Api\Account;

use Illuminate\Foundation\Http\FormRequest;

/**
 * The signed-in user's own profile (REQ-M15-02). The email comes from Google and is not editable.
 */
class UpdateAccountRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->name)) {
            $this->merge(['name' => trim($this->name)]);
        }
        if (is_string($this->mobile_number)) {
            $mobile = preg_replace('/[\s-]/', '', $this->mobile_number);
            $this->merge(['mobile_number' => $mobile === '' ? null : $mobile]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:100'],
            // Philippine mobile numbers: 09XXXXXXXXX or +639XXXXXXXXX.
            'mobile_number' => ['nullable', 'string', 'regex:/^(09|\+639)\d{9}$/'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['mobile_number.regex' => 'Enter a Philippine mobile number, like 09171234567.'];
    }
}
