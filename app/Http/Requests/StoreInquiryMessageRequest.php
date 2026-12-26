<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Validator;

/** One inquiry message (WP-2.6): text only, up to 2,000 characters. Party checks are in the controllers. */
class StoreInquiryMessageRequest extends FormRequest
{
    public const MAX_LENGTH = 2000;

    public function authorize(): bool
    {
        // Customers use this too, on addresses without a business.
        if ($this->route('supplier') !== null) {
            Gate::authorize('update', $this->route('supplier'));
        }

        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'body' => ['required', 'string', 'max:'.self::MAX_LENGTH],
            'attachments' => ['prohibited'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'body.required' => 'Write a message first.',
            'attachments.prohibited' => 'Messages are text only. Files cannot be attached.',
        ];
    }

    /** @return list<callable> */
    public function after(): array
    {
        // US-M18-02: a file is refused under any field name, not silently dropped.
        return [function (Validator $validator): void {
            if ($this->allFiles() !== [] && ! $validator->errors()->has('attachments')) {
                $validator->errors()->add('attachments', $this->messages()['attachments.prohibited']);
            }
        }];
    }
}
