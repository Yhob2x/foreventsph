<?php

namespace App\Http\Resources\Supplier;

use App\Support\Privacy\ContactMask;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Private inquiry allowlist for accepted members of the addressed supplier.
 */
class SupplierInquiryResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $inquiry = $this->resource;
        $hidden = $inquiry->supplier->hidesCustomerContact();

        return [
            'id' => $inquiry->ulid,
            'contact' => [
                'name' => $hidden ? 'Customer' : $inquiry->contact_name,
                'email' => $hidden ? null : $inquiry->contact_email,
                'mobile' => $hidden ? null : $inquiry->contact_mobile,
                'preferred_method' => $inquiry->preferred_contact_method,
                'hidden' => $hidden,
            ],
            'event' => [
                'type' => $inquiry->eventType?->name,
                'date' => $inquiry->event_date?->toDateString(),
                'location' => $inquiry->location?->name,
                'guest_count' => $inquiry->guest_count,
                'budget' => $inquiry->budget,
            ],
            'message' => $hidden ? ContactMask::mask($inquiry->message) : $inquiry->message,
            'status' => $inquiry->status?->value,
            'outcome' => $inquiry->outcome?->value,
            'viewed_at' => $inquiry->viewed_at?->toISOString(),
            'responded_at' => $inquiry->responded_at?->toISOString(),
            'closed_at' => $inquiry->closed_at?->toISOString(),
            'created_at' => $inquiry->created_at?->toISOString(),
            // Messages with the customer (WP-2.6); null for a guest inquiry.
            'thread' => $inquiry->threadSummary(),
        ];
    }
}
