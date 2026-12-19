<?php

namespace App\Http\Requests\Supplier;

use Closure;
use Illuminate\Foundation\Http\FormRequest;

/** Logo and cover uploads (M09). Authorization is checked in the controller through SupplierPolicy. */
class StoreSupplierImageRequest extends FormRequest
{
    /** Shared with portfolio uploads: real JPEG/PNG/WebP, 10 MB, 8,000 px per side, 24 MP. */
    public static function imageRules(): array
    {
        return [
            'required',
            'file',
            'image',
            'mimes:jpeg,jpg,png,webp',
            'mimetypes:image/jpeg,image/png,image/webp',
            'max:10240',
            'dimensions:max_width=8000,max_height=8000',
            function (string $attribute, mixed $value, Closure $fail): void {
                $dimensions = @getimagesize($value->getRealPath());
                if ($dimensions === false || ($dimensions[0] * $dimensions[1]) > 24_000_000) {
                    $fail('The image must not exceed 24 megapixels.');
                }
            },
        ];
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'image' => self::imageRules(),
            'rights_attested' => ['required', 'accepted'],
        ];
    }
}
