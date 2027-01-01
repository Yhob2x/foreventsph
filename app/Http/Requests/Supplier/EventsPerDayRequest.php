<?php

namespace App\Http\Requests\Supplier;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/** How many events a business takes in one day (WP-9.51); null stops counting. */
class EventsPerDayRequest extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize('update', $this->route('supplier'));

        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['events_per_day' => ['present', 'nullable', 'integer', 'min:1', 'max:100']];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return array_fill_keys(['events_per_day.integer', 'events_per_day.min', 'events_per_day.max'], 'Enter a number from 1 to 100.');
    }
}
