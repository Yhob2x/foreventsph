<?php

namespace App\Http\Requests\Api\EventPlans;

use App\Enums\EventPlanVisibility;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** What the owner lets others see. A preview uses the same choices without the agreement. */
class PublishEventPlanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // the controller checks EventPlanPolicy
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'creator_name' => ['required', 'string', 'min:2', 'max:80'],
            'include_budget' => ['required', 'boolean'],
            'include_suppliers' => ['required', 'boolean'],
            'include_inspiration' => ['required', 'boolean'],
            'cover' => ['nullable', 'string', 'max:26'],
        ] + ($this->routeIs('*.preview') ? [] : [
            'visibility' => ['required', Rule::in([EventPlanVisibility::Unlisted->value, EventPlanVisibility::Public->value])],
            'consent' => ['accepted'],
        ]);
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'creator_name.required' => 'Choose the name people will see.',
            'consent.accepted' => 'Confirm that you agree to share this version of your plan.',
        ];
    }
}
