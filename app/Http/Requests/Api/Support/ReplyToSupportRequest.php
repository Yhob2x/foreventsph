<?php

namespace App\Http\Requests\Api\Support;

use Illuminate\Auth\Access\Response;
use Illuminate\Support\Facades\Gate;

/** The person writes again on their own ticket. `reopen` is needed on a resolved one. */
class ReplyToSupportRequest extends SupportMessageRequest
{
    /** Before the rules, so an invalid request does not tell a stranger that the ticket exists. */
    public function authorize(): Response
    {
        return Gate::inspect('view', $this->route('ticket'));
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return parent::rules() + ['reopen' => ['sometimes', 'boolean']];
    }
}
