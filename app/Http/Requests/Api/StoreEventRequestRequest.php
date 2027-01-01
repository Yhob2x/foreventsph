<?php

namespace App\Http\Requests\Api;

use App\Enums\LocationType;
use App\Support\LocalDate;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Customer event request (WP-2.5, BR-131/BR-132/BR-137). Taxonomy is referenced by slug and must be
 * active; the location is an active Negros city or municipality (the locations table holds Negros only).
 */
class StoreEventRequestRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // the route requires an active customer account
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'categories' => ['required', 'array', 'min:1', 'max:5'],
            'categories.*' => ['required', 'string', 'distinct', Rule::exists('supplier_categories', 'slug')->where('is_active', true)],
            'event_type' => ['required', 'string', Rule::exists('event_types', 'slug')->where('is_active', true)],
            'event_date' => ['bail', 'required', 'string', 'date_format:Y-m-d', 'after_or_equal:'.LocalDate::today()],
            'event_time' => ['bail', 'nullable', 'string', 'date_format:H:i'],
            'location' => ['required', 'string', Rule::exists('locations', 'slug')->where('is_active', true)
                ->whereIn('type', [LocationType::City->value, LocationType::Municipality->value])],
            'guest_count' => ['required', 'integer', 'min:1', 'max:65535'],
            'budget_total' => ['nullable', 'numeric', 'min:0', 'max:9999999999.99'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'consent' => ['accepted'],
            // "Also let other verified suppliers apply" (WP-8.1), stored with its own consent text.
            'open_to_applications' => ['sometimes', 'boolean'],
            // The event plan it is sent from (WP-6.6); EventRequestService checks that it is theirs.
            'plan' => ['sometimes', 'nullable', 'string', 'max:26'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'categories.required' => 'Choose at least one service you need.',
            'categories.max' => 'Choose up to 5 services.',
            'categories.*.exists' => 'Choose services from the list.',
            'event_type.exists' => 'Choose an available event type.',
            'location.exists' => 'Choose a town or city in Negros.',
            'event_date.after_or_equal' => 'The event date cannot be in the past.',
            'event_time' => 'Enter the start time, for example 14:30.',
            'consent.accepted' => 'Please agree to how your request is shared.',
        ];
    }
}
