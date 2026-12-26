<?php

namespace App\Http\Requests\Admin\ContentStudio;

use App\Enums\CaptionStyle;
use App\Enums\PromoRatio;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;

/** Saves the texts, look, photos and caption of a post. */
class UpdateContentRequest extends PreviewContentRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'version' => ['required', 'integer'],
            'title' => ['sometimes', 'required', 'string', 'min:2', 'max:150'],
            'caption' => ['sometimes', 'present', 'nullable', 'string', 'max:5000'],
            'caption_style' => ['sometimes', Rule::enum(CaptionStyle::class)],
            'hashtags' => ['sometimes', 'array', 'max:15'],
            'hashtags.*' => ['string', 'max:60', 'distinct', 'regex:/^#[\p{L}\p{N}_]+$/u'],
            'ratio' => ['sometimes', Rule::enum(PromoRatio::class)],
        ] + $this->designRules('sometimes');
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['title.required' => 'Enter a name for the post.', 'hashtags.*.regex' => 'Write hashtags like #EventPlanning, with letters and numbers only.'];
    }

    /** @return array<string, mixed> */
    public function changes(): array
    {
        $data = Arr::except($this->validated(), ['version', 'template']);
        if (array_key_exists('caption', $data)) {
            $data['caption'] = (string) $data['caption'];
        }

        return $data;
    }
}
