<?php

namespace App\Http\Requests\Api\EventPlans;

use App\Enums\EventPlanDocumentCategory;
use Illuminate\Auth\Access\Response;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** Uploading a file to a plan, or changing what is written about it. EventPlanDocumentService checks what the file is. */
class SaveEventPlanDocumentRequest extends FormRequest
{
    /** Before the rules, so an invalid request does not tell a stranger that the plan exists. */
    public function authorize(): Response
    {
        return Gate::inspect('edit', $this->route('plan'));
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $new = $this->isMethod('POST');

        return ($new ? ['file' => ['required', 'file', 'max:10240']] : []) + [
            'category' => [$new ? 'required' : 'sometimes', Rule::enum(EventPlanDocumentCategory::class)],
            // Left out on upload: the name of the file.
            'name' => $new ? ['nullable', 'string', 'max:150'] : ['sometimes', 'required', 'string', 'max:150'],
            'task' => ['sometimes', 'nullable', 'string', 'max:26'],
            'budget_item' => ['sometimes', 'nullable', 'string', 'max:26'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'file.required' => 'Choose a file.',
            'file' => 'The file could not be uploaded. Choose a file of 10 MB or smaller, or try again.',
            'category' => 'Choose what kind of document this is.',
            'name.max' => 'Use at most 150 letters for the name.',
            'name' => 'Write a name for this document.',
        ];
    }
}
