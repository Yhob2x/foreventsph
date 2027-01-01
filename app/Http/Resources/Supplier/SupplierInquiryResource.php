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
                'erased' => $inquiry->anonymized_at !== null,
            ],
            'event' => [
                'type' => $inquiry->eventType?->name,
                'date' => $inquiry->event_date?->toDateString(),
                'time' => $inquiry->event_time,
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
            // About a full event package (WP-8.2). `plan` only after the customer let this business in.
            'full_package' => $inquiry->package?->full_event_type_id === null ? null : [
                'name' => $inquiry->package->name,
                'plan' => $inquiry->plan !== null && $inquiry->plan->organizer_supplier_id === $inquiry->supplier_id && $inquiry->plan->roleOf($request->user()) !== null ? $inquiry->plan->ulid : null,
            ],
            // Messages with the customer (WP-2.6); null for a guest inquiry.
            'thread' => $inquiry->threadSummary(),
        ];
    }
}
