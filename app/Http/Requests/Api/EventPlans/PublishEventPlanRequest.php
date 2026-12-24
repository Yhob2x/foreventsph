<?php

namespace App\Http\Requests\Api\EventPlans;

use App\Enums\EventPlanVisibility;
use Illuminate\Auth\Access\Response;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** What the owner lets others see. A preview uses the same choices without the agreement. */
class PublishEventPlanRequest extends FormRequest
{
    /** Before the rules, so an invalid request does not tell a stranger that the plan exists. */
    public function authorize(): Response
    {
        return Gate::inspect('own', $this->route('plan'));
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
            'preview_key' => ['required', 'string', 'size:64'],
        ]);
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'creator_name.required' => 'Choose the name people will see.',
            'preview_key.*' => 'Open the preview again before you publish.',
            'consent.accepted' => 'Confirm that you agree to share this version of your plan.',
        ];
    }
}
