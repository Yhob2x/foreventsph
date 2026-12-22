<?php

namespace App\Http\Requests\Api;

/** "Share my contact" with one supplier on the customer's own request (WP-3.4, REQ-M24-03). */
class ShareContactRequest extends AcceptProposalRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [...parent::rules(), 'supplier' => ['required', 'string', 'max:191']];
    }
}
