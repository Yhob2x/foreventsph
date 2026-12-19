<?php

namespace App\Http\Requests\Supplier;

use Illuminate\Foundation\Http\FormRequest;

class StoreSupplierBusinessRequest extends FormRequest
{
    use SupplierProfileRules;

    public function authorize(): bool
    {
        return $this->user()?->hasRole('supplier') ?? false;
    }

    protected function prepareForValidation(): void
    {
        $this->normaliseProfileInput($this);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return $this->profileRules(null, creating: true);
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return $this->profileMessages();
    }

    /** @return array<string, mixed> */
    public function profileData(): array
    {
        return $this->withLocationId($this->validated());
    }
}
