<?php

namespace App\Http\Requests\Api\Support;

use App\Enums\SupportPriority;
use App\Enums\SupportThreadStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** What an admin changes on a ticket: one thing per request. `seen` is the newest message on screen, needed to resolve or close. */
class UpdateSupportTicketRequest extends FormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'status' => ['sometimes', 'required', 'prohibits:priority,assigned_admin', Rule::enum(SupportThreadStatus::class)],
            'seen' => ['nullable', 'string', 'max:26'],
            'priority' => ['sometimes', 'required', 'prohibits:assigned_admin', Rule::enum(SupportPriority::class)],
            // Null takes the ticket away from whoever has it, so an empty request must not count as that.
            'assigned_admin' => [$this->hasAny(['status', 'priority']) ? 'sometimes' : 'present', 'nullable', 'string', 'max:26'],
        ];
    }
}
