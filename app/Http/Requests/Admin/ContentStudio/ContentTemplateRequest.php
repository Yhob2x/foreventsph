<?php

namespace App\Http\Requests\Admin\ContentStudio;

use App\Models\ContentTemplate;
use App\Support\ContentStudio\ContentDesign;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Changes an admin's own template. The layout stays. */
class ContentTemplateRequest extends FormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        $template = $this->route('template');

        return [
            'name' => ['sometimes', 'required', 'string', 'min:2', 'max:100'],
            'description' => ['sometimes', 'nullable', 'string', 'max:255'],
            'palette' => ['sometimes', 'required', Rule::in(array_keys(ContentDesign::PALETTES))],
            'typography' => ['sometimes', 'required', Rule::in(array_keys(ContentDesign::TYPOGRAPHY))],
            'hidden_sections' => ['sometimes', 'array'],
            'hidden_sections.*' => ['distinct', Rule::in($template instanceof ContentTemplate ? array_keys($template->layout->sections()) : [])],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['name.required' => 'Enter a name.'];
    }
}
