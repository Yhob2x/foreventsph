<?php

namespace App\Http\Requests\Api\EventPlans;

use App\Enums\EventPlanSetting;
use App\Enums\LocationType;
use App\Models\EventPlan;
use App\Support\LocalDate;
use Illuminate\Auth\Access\Response;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** Creates or changes a plan's own details. Only a title and an event type are needed to start. */
class SaveEventPlanRequest extends FormRequest
{
    /** Before the rules, so an invalid request does not tell a stranger that the plan exists. */
    public function authorize(): Response
    {
        return $this->route('plan') === null ? Response::allow() : Gate::inspect('edit', $this->route('plan'));
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $creating = $this->isMethod('POST');

        return ($creating ? [
            'request_key' => ['required', 'uuid'],
            // What the starter lists should hold: all of it, the services only, or nothing.
            'checklist' => ['sometimes', Rule::in(['full', 'services', 'empty'])],
            'services' => ['sometimes', 'array', 'max:30'],
            'services.*' => ['required', 'string', 'distinct', Rule::exists('supplier_categories', 'slug')->where('is_active', true)],
        ] : []) + [
            'title' => [$creating ? 'required' : 'sometimes', 'string', 'min:2', 'max:150'],
            'event_type' => [$creating ? 'required' : 'sometimes', 'string', Rule::exists('event_types', 'slug')->where('is_active', true)],
            'theme' => ['sometimes', 'nullable', 'string', 'max:100'],
            'style' => ['sometimes', 'nullable', 'string', 'max:60'],
            'setting' => ['sometimes', 'nullable', Rule::enum(EventPlanSetting::class)],
            'colors' => ['sometimes', 'nullable', 'array', 'list', 'max:6'],
            'colors.*' => ['required', 'string', 'distinct', 'regex:/\A#[0-9a-f]{6}\z/'],
            'venue_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'is_budget_flexible' => ['sometimes', 'boolean'],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ] + self::eventRules($this->route('plan'));
    }

    /**
     * Shared with copying a published plan.
     *
     * @return array<string, mixed>
     */
    public static function eventRules(?EventPlan $plan = null): array
    {
        $current = $plan?->event_date?->toDateString();

        return [
            // An event that has passed can still be edited, but no date may be moved into the past.
            'event_date' => ['bail', 'sometimes', 'nullable', 'string', 'date_format:Y-m-d', 'before:2100-01-01', function (string $attribute, mixed $value, \Closure $fail) use ($current): void {
                if (is_string($value) && $value !== $current && $value < LocalDate::today()) {
                    $fail('The event date cannot be in the past.');
                }
            }],
            'event_time' => ['bail', 'sometimes', 'nullable', 'string', 'date_format:H:i'],
            'is_date_confirmed' => ['sometimes', 'boolean'],
            'location' => ['sometimes', 'nullable', 'string', Rule::exists('locations', 'slug')->where('is_active', true)
                ->whereIn('type', [LocationType::City->value, LocationType::Municipality->value])],
            'guest_count' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:65535'],
            'budget_total' => ['sometimes', 'nullable', 'numeric', 'decimal:0,2', 'min:0', 'max:9999999999.99'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return self::texts();
    }

    /** @return array<string, string> */
    public static function texts(): array
    {
        return [
            'title.required' => 'Give your plan a name.',
            'title.string' => 'Give your plan a name.',
            'title.min' => 'Give your plan a name of at least 2 letters.',
            'budget_total.max' => 'Enter a smaller amount.',
            'event_type.exists' => 'Choose an event type from the list.',
            'colors.max' => 'Choose up to 6 colors.',
            'colors.*.distinct' => 'You chose the same color twice.',
            'colors.*.regex' => 'Choose a color from the color box.',
            'event_time' => 'Enter the start time, for example 14:30.',
            'location.exists' => 'Choose a town or city in Negros.',
            'budget_total.decimal' => 'Enter an amount in pesos with at most 2 decimals.',
        ];
    }
}
