<?php

namespace App\Http\Resources\Supplier;

use App\Models\SupplierQuotation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin SupplierQuotation */
class QuotationResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->ulid,
            'customer_name' => $this->customer_name,
            'event_name' => $this->event_name,
            'event_date' => $this->event_date?->toDateString(),
            'lines' => $this->lines,
            'total_amount' => $this->total_amount,
            'inclusions' => $this->inclusions,
            'note' => $this->note,
            'valid_until' => $this->valid_until?->toDateString(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
