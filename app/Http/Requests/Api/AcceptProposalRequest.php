<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

/** Accepting a proposal shares the customer's contact with that supplier, so consent is required (WP-3.4, BR-171). */
class AcceptProposalRequest extends FormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['consent' => ['accepted']];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['consent.accepted' => 'Please agree to share your contact details with this supplier.'];
    }
}
