<?php

namespace App\Http\Requests\Supplier;

use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/** Logo and cover uploads (M09). */
class StoreSupplierImageRequest extends FormRequest
{
    /**
     * Shared with portfolio uploads: real JPEG/PNG/WebP up to 50 MB and 100 megapixels. Any phone photo
     * fits; the queue job compresses it to WebP and deletes the original. The pixel cap stops
     * decompression bombs from exhausting the worker's memory.
     */
    public static function imageRules(): array
    {
        return [
            'bail', // the closure below needs a real file
            'required',
            'file',
            'image',
            'mimes:jpeg,jpg,png,webp',
            'mimetypes:image/jpeg,image/png,image/webp',
            'max:51200',
            function (string $attribute, mixed $value, Closure $fail): void {
                $dimensions = @getimagesize($value->getRealPath());
                if ($dimensions === false || ($dimensions[0] * $dimensions[1]) > 100_000_000) {
                    $fail('The image must not exceed 100 megapixels.');
                }
            },
        ];
    }

    public function authorize(): bool
    {
        // Non-members get 404 before any validation detail is returned.
        Gate::authorize('update', $this->route('supplier'));

        return true;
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
