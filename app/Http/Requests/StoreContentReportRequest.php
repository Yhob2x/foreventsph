<?php

namespace App\Http\Requests;

use App\Enums\ContentReportReason;
use App\Enums\ContentReportTarget;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Content report (WP-2.11). `target` is a portfolio item or inquiry message ulid, or a supplier or event plan slug, per
 * `target_type`. Whether the reporter may see the target is checked by the service (404 otherwise).
 */
class StoreContentReportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'target_type' => ['required', Rule::enum(ContentReportTarget::class)],
            'target' => ['required', 'string', 'max:160'],
            'reason' => ['required', Rule::enum(ContentReportReason::class)],
            'details' => ['nullable', 'string', 'max:1000', Rule::requiredIf($this->input('reason') === ContentReportReason::Other->value)],
            'reporter_email' => ['nullable', 'email:rfc', 'max:255'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['details.required' => 'Tell us what is wrong when you choose Other.'];
    }
}
