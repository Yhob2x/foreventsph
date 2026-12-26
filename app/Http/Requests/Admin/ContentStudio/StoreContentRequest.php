<?php

namespace App\Http\Requests\Admin\ContentStudio;

use App\Enums\PromoRatio;
use Illuminate\Validation\Rule;

/** Steps 1 to 4: the kind of post, its data, a template that fits and the size to start with. */
class StoreContentRequest extends ContentDataRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return parent::rules() + [
            'template' => ['required', 'string', Rule::exists('content_templates', 'ulid')->whereNull('deleted_at')->whereIn('layout', $this->layouts())],
            'ratio' => ['required', Rule::enum(PromoRatio::class)],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return parent::messages() + ['template.required' => 'Choose a template.', 'template.exists' => 'This template does not fit this kind of post.'];
    }
}
