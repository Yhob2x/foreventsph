<?php

namespace App\Http\Requests\Supplier;

use App\Enums\LeadDeclineReason;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** Decline a lead (WP-3.2) with an optional reason. Declining is always free (FR-08, §2.2). */
class DeclineLeadRequest extends FormRequest
{
    public function authorize(): bool
    {
        // Non-members get 404 before any validation detail is returned.
        Gate::authorize('update', $this->route('supplier'));

        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['reason' => ['nullable', Rule::enum(LeadDeclineReason::class)]];
    }
}
