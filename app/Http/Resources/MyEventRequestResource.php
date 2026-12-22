<?php

namespace App\Http\Resources;

use App\Enums\EventRequestStatus;
use App\Models\EventRequest;
use App\Models\SupplierCategory;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The customer's own event request (WP-2.5). Explicit allowlist: never the admin note, consent ids
 * or internal ids. A spam rejection reads as "closed" so the spam check is not revealed.
 *
 * @mixin EventRequest
 */
class MyEventRequestResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $status = $this->status === EventRequestStatus::RejectedSpam ? EventRequestStatus::Closed : $this->status;

        return [
            'id' => $this->ulid,
            'status' => $status->value,
            'can_cancel' => $this->status->isLive(),
            'event_type' => $this->eventType === null ? null : ['slug' => $this->eventType->slug, 'name' => $this->eventType->name],
            'event_date' => $this->event_date?->toDateString(),
            'location' => $this->location === null ? null : ['slug' => $this->location->slug, 'name' => $this->location->name],
            'guest_count' => $this->guest_count,
            'budget_total' => $this->budget_total,
            'categories' => $this->categories->map(fn (SupplierCategory $category) => ['slug' => $category->slug, 'name' => $category->name])->values(),
            'notes' => $this->notes,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
