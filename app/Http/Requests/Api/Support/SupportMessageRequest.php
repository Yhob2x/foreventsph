<?php

namespace App\Http\Requests\Api\Support;

use App\Services\Support\SupportService;
use Illuminate\Foundation\Http\FormRequest;

/** The text and files of any support message (WP-9.18). SupportService checks what each file really is. */
class SupportMessageRequest extends FormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'body' => ['required', 'string', 'max:2000'],
            'files' => ['nullable', 'array', 'list', 'max:'.SupportService::MAX_FILES],
            'files.*' => ['required', 'file', 'max:10240'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'body.required' => 'Write a message first.',
            'body.max' => 'Use at most 2,000 characters.',
            'files.max' => 'Add up to '.SupportService::MAX_FILES.' files to one message.',
            'files.*' => 'A file could not be uploaded. Choose files of 10 MB or smaller, or try again.',
        ];
    }
}
