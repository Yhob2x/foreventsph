<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

/** A photo for the home hero (WP-9.39). The size in pixels is checked before the picture is decoded. */
class HomeHeroPhotoRequest extends FormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['photo' => ['bail', 'required', 'file', 'mimes:jpeg,jpg,png,webp', 'mimetypes:image/jpeg,image/png,image/webp', 'max:8192', 'dimensions:min_width=200,min_height=200,max_width=6000,max_height=6000']];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'photo.mimes' => 'Upload a JPG, PNG or WebP picture.',
            'photo.mimetypes' => 'Upload a JPG, PNG or WebP picture.',
            'photo.max' => 'The picture must be 8 MB or smaller.',
            'photo.dimensions' => 'Each side of the picture must be between 200 and 6000 pixels.',
        ];
    }
}
