<?php

namespace App\Http\Requests\Admin;

use App\Services\Discovery\HomeHero;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** All slides together, or the new order of the photos (WP-9.39). The permission is checked on the route. */
class UpdateHomeHeroRequest extends FormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'slides' => ['required_without:photos', 'array', 'size:'.count(HomeHero::slideKeys())],
            'slides.*.key' => ['required', 'string', 'distinct', Rule::in(HomeHero::slideKeys())],
            'slides.*.enabled' => ['required', 'boolean'],
            'slides.*.title' => ['required', 'string', 'max:60'],
            'slides.*.accent' => ['present', 'nullable', 'string', 'max:60'],
            'slides.*.text' => ['required', 'string', 'max:160'],
            'photos' => ['sometimes', 'array', 'max:50'],
            'photos.*' => ['string', 'max:255'],
        ];
    }

    /** @return array<string, string> */
    public function attributes(): array
    {
        return ['slides.*.title' => 'headline', 'slides.*.accent' => 'teal part of the headline', 'slides.*.text' => 'text'];
    }
}
