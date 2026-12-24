<?php

namespace App\Http\Requests\Api\EventPlans;

use App\Enums\EventPlanGuestReply;
use Illuminate\Auth\Access\Response;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** One guest. The rules and texts are also used for every row of an imported file. */
class SaveEventPlanGuestRequest extends FormRequest
{
    /** Before the rules, so an invalid request does not tell a stranger that the plan exists. */
    public function authorize(): Response
    {
        return Gate::inspect('edit', $this->route('plan'));
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return self::guestRules($this->isMethod('POST')) + ($this->isMethod('POST') ? [] : ['attended' => ['sometimes', 'boolean']]);
    }

    /** @return array<string, mixed> */
    public static function guestRules(bool $new): array
    {
        return [
            'name' => [$new ? 'required' : 'sometimes', 'string', 'max:120'],
            'group_name' => ['sometimes', 'nullable', 'string', 'max:60'],
            'seats' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'reply' => ['sometimes', Rule::enum(EventPlanGuestReply::class)],
            'dietary' => ['sometimes', 'nullable', 'string', 'max:150'],
            'table_name' => ['sometimes', 'nullable', 'string', 'max:60'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:1000'],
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
            'name.required' => 'Write the name of the guest or family.',
            'name.string' => 'Write the name of the guest or family.',
            'name.max' => 'Use at most 120 letters for the name.',
            'group_name.max' => 'Use at most 60 letters for the group.',
            'seats' => 'Enter how many seats they need, from 1 to 50.',
            'reply' => 'Use one of these replies: not invited, invited, attending, maybe, declined.',
            'dietary.max' => 'Use at most 150 letters for the food needs.',
            'table_name.max' => 'Use at most 60 letters for the table.',
            'notes.max' => 'Use at most 1,000 letters for the notes.',
        ];
    }
}
