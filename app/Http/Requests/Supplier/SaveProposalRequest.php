<?php

namespace App\Http\Requests\Supplier;

use App\Enums\ProposalAvailability;
use App\Support\LocalDate;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * Save a proposal draft for a lead (WP-3.3, BR-181). Only these fields are read: any total or line total
 * the client sends is ignored, the server computes them (BR-183). Validity against the event date is
 * checked by ProposalService, which knows the request.
 */
class SaveProposalRequest extends FormRequest
{
    public const MAX_ITEMS = 30;

    public const MAX_PHOTOS = 6;

    public function authorize(): bool
    {
        // Non-members get 404 before any validation detail is returned.
        Gate::authorize('update', $this->route('supplier'));

        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:150'],
            'summary' => ['nullable', 'string', 'max:5000'],
            'exclusions' => ['nullable', 'string', 'max:2000'],
            'availability' => ['nullable', Rule::enum(ProposalAvailability::class)],
            'photos' => ['sometimes', 'array', 'max:'.self::MAX_PHOTOS],
            'photos.*' => ['string', 'max:26', 'distinct'],
            'valid_until' => ['bail', 'required', 'string', 'date_format:Y-m-d', 'after_or_equal:'.LocalDate::today()],
            'terms_note' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1', 'max:'.self::MAX_ITEMS],
            'items.*.description' => ['required', 'string', 'max:500'],
            // Bounds keep every line inside DECIMAL(12,2).
            'items.*.quantity' => ['required', 'numeric', 'decimal:0,2', 'gt:0', 'max:10000'],
            'items.*.unit_price' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:999999.99'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'photos.max' => 'Choose up to '.self::MAX_PHOTOS.' photos.',
            'items.*.description.required' => 'Item :position: enter a description.',
            'items.*.description.max' => 'Item :position: keep the description under 500 characters.',
            'items.*.quantity' => 'Item :position: enter the quantity as a number only, for example 100. The most is 10,000.',
            'items.*.unit_price' => 'Item :position: enter the unit price as an amount, for example 25,000. The most is ₱999,999.99.',
        ];
    }
}
