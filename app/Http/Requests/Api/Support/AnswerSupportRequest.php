<?php

namespace App\Http\Requests\Api\Support;

use App\Enums\SupportThreadStatus;
use Illuminate\Validation\Rule;

/** An admin's answer. Left out, `status` is Waiting for customer: it is their turn. */
class AnswerSupportRequest extends SupportMessageRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return parent::rules() + ['status' => ['sometimes', Rule::in([SupportThreadStatus::WaitingForCustomer->value, SupportThreadStatus::InProgress->value])]];
    }
}
