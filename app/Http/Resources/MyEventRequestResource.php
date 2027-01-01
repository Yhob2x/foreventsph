<?php

namespace App\Http\Resources;

use App\Enums\EventRequestStatus;
use App\Enums\LeadDistributionStatus;
use App\Enums\LeadSource;
use App\Models\EventRequest;
use App\Models\SupplierCategory;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The customer's own event request (WP-2.5). Explicit allowlist: never the admin note, consent ids
 * or internal ids. A spam rejection reads as "closed" so the spam check is not revealed. Since WP-3.1:
 * how many suppliers it was shared with (real distributions only) and, once matching ran, the requested
 * services nobody matched (BR-158). Never which suppliers.
 *
 * @mixin EventRequest
 */
class MyEventRequestResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $matched = $this->knownLeads->where('source', LeadSource::Matched);
        $status = $this->status === EventRequestStatus::RejectedSpam ? EventRequestStatus::Closed : $this->status;

        return [
            'id' => $this->ulid,
            'status' => $status->value,
            'can_cancel' => $this->status->isLive(),
            'event_type' => $this->eventType === null ? null : ['slug' => $this->eventType->slug, 'name' => $this->eventType->name],
            'event_date' => $this->event_date?->toDateString(),
            'event_time' => $this->event_time,
            'location' => $this->location === null ? null : ['slug' => $this->location->slug, 'name' => $this->location->name],
            'guest_count' => $this->guest_count,
            'budget_total' => $this->budget_total,
            'categories' => $this->categories->map(fn (SupplierCategory $category) => ['slug' => $category->slug, 'name' => $category->name])->values(),
            'notes' => $this->notes,
            'suppliers_found' => $matched->count(),
            // WP-3.2: how many of them declined (a count only, never which supplier).
            'suppliers_declined' => $matched->where('status', LeadDistributionStatus::Declined)->count(),
            // WP-8.1: suppliers who applied and sent an offer; whether more can.
            'applications' => $this->knownLeads->count() - $matched->count(),
            'open_to_applications' => $this->open_to_applications && $this->status->isLive(),
            'unmatched_categories' => $this->unmatchedCategories()->pluck('name'),
            // WP-9.14: services every asked supplier declined.
            'declined_categories' => $this->declinedCategories()->pluck('name'),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
