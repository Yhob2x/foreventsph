<?php

namespace App\Http\Requests\Supplier;

use App\Models\Supplier;
use Illuminate\Foundation\Http\FormRequest;

/** Authorization: SupplierPolicy@update in the controller (non-members get 404). */
class UpdateSupplierProfileRequest extends FormRequest
{
    use SupplierProfileRules;

    protected function prepareForValidation(): void
    {
        $this->normaliseProfileInput($this);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        /** @var Supplier $supplier */
        $supplier = $this->route('supplier');

        return $this->profileRules($supplier, creating: false);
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
