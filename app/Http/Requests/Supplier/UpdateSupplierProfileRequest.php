<?php

namespace App\Http\Requests\Supplier;

use App\Models\Supplier;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class UpdateSupplierProfileRequest extends FormRequest
{
    use SupplierProfileRules;

    public function authorize(): bool
    {
        // Non-members get 404 before any validation detail is returned.
        Gate::authorize('update', $this->route('supplier'));

        return true;
    }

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
