<?php

namespace App\Http\Requests\Supplier;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/** A quotation to save or to preview (WP-4.8). Totals the page sends are ignored: the server adds them up. */
class QuotationRequest extends FormRequest
{
    /** As many as an offer can have, so every offer can become a quotation. */
    public const MAX_LINES = SaveProposalRequest::MAX_ITEMS;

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
            'customer_name' => ['nullable', 'string', 'max:120'],
            'event_name' => ['nullable', 'string', 'max:120'],
            'event_date' => ['bail', 'nullable', 'string', 'date_format:Y-m-d'],
            'event_time' => ['bail', 'nullable', 'string', 'date_format:H:i'],
            'valid_until' => ['bail', 'nullable', 'string', 'date_format:Y-m-d'],
            'inclusions' => ['nullable', 'string', 'max:1000'],
            'note' => ['nullable', 'string', 'max:500'],
            'lines' => ['required', 'array', 'min:1', 'max:'.self::MAX_LINES],
            'lines.*.description' => ['required', 'string', 'max:500'],
            'lines.*.quantity' => ['required', 'numeric', 'decimal:0,2', 'gt:0', 'max:10000'],
            'lines.*.unit_price' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:999999.99'],
            // Where it was made from. Read only when it is first saved.
            'inquiry' => ['nullable', 'string', 'max:26'],
            'proposal' => ['nullable', 'string', 'max:26'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'event_time' => 'Enter the start time, for example 14:30.',
            'lines.required' => 'Add at least one line.',
            'lines.max' => 'A quotation has up to '.self::MAX_LINES.' lines.',
            'lines.*.description.required' => 'Line :position: enter a description.',
            'lines.*.description.max' => 'Line :position: keep the description under 500 characters.',
            'lines.*.quantity' => 'Line :position: enter the quantity as a number only, for example 100. The most is 10,000.',
            'lines.*.unit_price' => 'Line :position: enter the price as an amount, for example 25,000. The most is ₱999,999.99.',
        ];
    }
}
