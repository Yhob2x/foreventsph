<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

/** Library picture or artwork of a template. The size in pixels is checked before the picture is decoded. */
class PromoImageRequest extends FormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['image' => ['bail', 'required', 'file', 'mimes:jpeg,jpg,png,webp', 'mimetypes:image/jpeg,image/png,image/webp', 'max:8192', 'dimensions:max_width=6000,max_height=6000']];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'image.mimes' => 'Upload a JPG, PNG or WebP picture.',
            'image.mimetypes' => 'Upload a JPG, PNG or WebP picture.',
            'image.max' => 'The picture must be 8 MB or smaller.',
            'image.dimensions' => 'The picture can be at most 6000 pixels on each side.',
        ];
    }
}
