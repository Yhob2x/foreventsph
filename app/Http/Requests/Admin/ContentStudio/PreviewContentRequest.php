<?php

namespace App\Http\Requests\Admin\ContentStudio;

use App\Enums\PromoRatio;
use App\Models\ContentTemplate;
use App\Support\ContentStudio\ContentDesign;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** A design that is drawn but not saved. Names and figures are not accepted: they come from the stored snapshot. */
class PreviewContentRequest extends FormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['ratio' => ['required', Rule::enum(PromoRatio::class)], 'slide' => ['nullable', 'integer', 'between:1,'.(ContentDesign::MAX_POINTS + 2)]] + $this->designRules('required');
    }

    /** @return array<string, mixed> */
    protected function designRules(string $presence): array
    {
        $rules = [
            // A template deleted meanwhile still draws the posts that use it.
            'template' => ['sometimes', 'string', Rule::exists('content_templates', 'ulid')],
            'design' => [$presence, 'required', 'array:'.implode(',', [...array_keys(ContentDesign::LIMITS), 'points', 'palette', 'typography', 'hidden', 'photos'])],
            'design.points' => ['nullable', 'array', 'max:'.ContentDesign::MAX_POINTS],
            'design.points.*' => ['nullable', 'string', 'max:'.ContentDesign::POINT_LENGTH],
            'design.palette' => ['required_with:design', Rule::in(array_keys(ContentDesign::PALETTES))],
            'design.typography' => ['required_with:design', Rule::in(array_keys(ContentDesign::TYPOGRAPHY))],
            'design.hidden' => ['nullable', 'array', 'max:20'],
            'design.hidden.*' => ['string', 'max:40'],
            'design.photos' => ['nullable', 'array', 'max:3'],
            'design.photos.*' => ['array:id,x,y,zoom'],
            'design.photos.*.id' => ['required', 'string', 'size:26'],
            'design.photos.*.x' => ['nullable', 'numeric', 'between:0,1'],
            'design.photos.*.y' => ['nullable', 'numeric', 'between:0,1'],
            'design.photos.*.zoom' => ['nullable', 'numeric', 'between:1,3'],
        ];
        foreach (ContentDesign::LIMITS as $field => $max) {
            $rules["design.{$field}"] = ['nullable', 'string', "max:{$max}"];
        }

        return $rules;
    }

    public function template(): ?ContentTemplate
    {
        return $this->has('template') ? ContentTemplate::withTrashed()->where('ulid', $this->validated('template'))->firstOrFail() : null;
    }
}
