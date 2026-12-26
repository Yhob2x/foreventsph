<?php

namespace App\Http\Requests\Supplier;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/**
 * PUT bodies that replace a supplier's categories, service areas or event types with a list of
 * slugs. Which slugs are allowed, and how many, is checked by the controller's action against the
 * database (active rows only; service-area limit from EntitlementService).
 */
class ReplaceSelectionRequest extends FormRequest
{
    public function authorize(): bool
    {
        // Non-members get 404 before any validation detail is returned.
        Gate::authorize('update', $this->route('supplier'));

        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $field = $this->field();

        return [
            $field => ['present', 'array', 'max:50'],
            "{$field}.*" => ['string', 'distinct', 'max:160'],
        ];
    }

    public function field(): string
    {
        return (string) $this->route()?->defaults['selection'];
    }

    /** @return list<string> */
    public function slugs(): array
    {
        return array_values(array_map('strtolower', $this->validated()[$this->field()]));
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            '*.present' => 'Send the full list, even if it is empty.',
            '*.*.distinct' => 'Each item can be chosen only once.',
        ];
    }
}
