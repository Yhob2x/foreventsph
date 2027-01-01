<?php

namespace App\Http\Requests\Supplier;

use App\Models\SupplierAvailabilityDate;
use App\Support\LocalDate;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** One booking more or less on a date (WP-9.51). */
class BookDateRequest extends FormRequest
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
        return [
            'date' => ['bail', 'required', 'string', 'date_format:Y-m-d', 'after_or_equal:'.LocalDate::today(), 'before_or_equal:'.LocalDate::now()->addDays(SupplierAvailabilityDate::DAYS_AHEAD)->toDateString()],
            'change' => ['bail', 'required', 'integer', Rule::in([1, -1])],
            'private_notes' => ['sometimes', 'nullable', 'string', 'max:255'],
        ];
    }
}
