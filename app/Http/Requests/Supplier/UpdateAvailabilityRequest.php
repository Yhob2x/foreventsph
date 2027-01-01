<?php

namespace App\Http\Requests\Supplier;

use App\Enums\AvailabilityStatus;
use App\Models\SupplierAvailabilityDate;
use App\Support\LocalDate;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** One status for one or more dates (WP-9.50). `status: null` clears them. */
class UpdateAvailabilityRequest extends FormRequest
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
            'dates' => ['bail', 'required', 'array', 'list', 'max:'.(SupplierAvailabilityDate::DAYS_AHEAD + 1)],
            'dates.*' => ['bail', 'required', 'string', 'date_format:Y-m-d', 'after_or_equal:'.LocalDate::today(), 'before_or_equal:'.LocalDate::now()->addDays(SupplierAvailabilityDate::DAYS_AHEAD)->toDateString()],
            'status' => ['present', 'nullable', Rule::enum(AvailabilityStatus::class)],
            'private_notes' => ['sometimes', 'nullable', 'string', 'max:255'],
            'keep_unavailable' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'dates.required' => 'Choose at least one date.',
            'dates.max' => 'Choose dates within the next two years.',
            'dates.*.date_format' => 'One of the dates is not a real date.',
            'dates.*.after_or_equal' => 'Choose today or a later date.',
            'dates.*.before_or_equal' => 'Choose dates within the next two years.',
        ];
    }
}
