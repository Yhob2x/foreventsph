<?php

namespace App\Http\Requests\Api\Support;

use App\Enums\SupportCategory;
use Illuminate\Validation\Rule;

/** A new ticket: the first message with what it is about. */
class StoreSupportTicketRequest extends SupportMessageRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'category' => ['required', Rule::enum(SupportCategory::class)],
            'subject' => ['required', 'string', 'min:3', 'max:150'],
        ] + parent::rules();
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'category' => 'Choose what this is about.',
            'subject.max' => 'Use at most 150 characters for the subject.',
            'subject' => 'Write a short subject of at least 3 characters.',
            'body.required' => 'Tell us what happened or what you need.',
        ] + parent::messages();
    }
}
