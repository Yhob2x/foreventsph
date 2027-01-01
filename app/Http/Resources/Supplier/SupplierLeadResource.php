<?php

namespace App\Http\Resources\Supplier;

use App\Enums\LeadSource;
use App\Models\LeadDistribution;
use App\Models\SupplierCategory;
use App\Support\Privacy\ContactMask;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * What a lead recipient sees before the customer acts (§8.5, BR-170, REQ-M22-01): event type, date,
 * town, guest count, budget band, requested services and notes. Explicit allowlist: never the customer's
 * name, phone, email or user id, never the exact budget (BR-172), never other recipients. Notes are shown
 * with emails and phone numbers masked (WP-3.3); the stored text is unchanged. `shared_contact` (WP-3.4)
 * is filled only after the customer accepted this supplier's proposal or chose "Share my contact" with it
 * (BR-171), read from the customer's current account, and only while that account is active and
 * the business is not suspended.
 *
 * @mixin LeadDistribution
 */
class SupplierLeadResource extends JsonResource
{
    /**
     * BR-172 band boundaries are TBD (owner); these are a placeholder in pesos, lower bound inclusive.
     * shortcut: fixed in code, move to platform_settings if the owner wants to edit them.
     */
    public const BUDGET_BANDS = [0, 10_000, 30_000, 50_000, 100_000, 200_000];

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $eventRequest = $this->eventRequest;

        return [
            'id' => $this->ulid,
            'status' => $this->status->value,
            // The business applied to an open job (WP-8.1); otherwise matching sent it.
            'applied' => $this->source === LeadSource::Applied,
            'category' => $this->category?->name,
            'event_type' => $eventRequest->eventType?->name,
            'event_date' => $eventRequest->event_date?->toDateString(),
            'event_time' => $eventRequest->event_time,
            'location' => $eventRequest->location?->name,
            'guest_count' => $eventRequest->guest_count,
            'budget_band' => self::band($eventRequest->budget_total),
            'requested_services' => $eventRequest->categories->map(fn (SupplierCategory $category) => $category->name)->values(),
            'notes' => ContactMask::mask($eventRequest->notes),
            'received_at' => $this->distributed_at->toIso8601String(),
            'viewed_at' => $this->viewed_at?->toIso8601String(),
            'responded_at' => $this->responded_at?->toIso8601String(),
            'declined_at' => $this->declined_at?->toIso8601String(),
            'decline_reason' => $this->decline_reason?->value,
            'shared_contact' => $this->sharedContact(),
            'contact_hidden' => $this->supplier->hidesCustomerContact(),
            // Messages with the customer about the offer (WP-8.3).
            'thread' => $this->threadSummary(),
            // The newest proposal for this lead, if any (WP-3.3).
            'proposal' => $this->whenLoaded('latestProposal', fn () => $this->latestProposal === null ? null : new SupplierProposalResource($this->latestProposal)),
        ];
    }

    /** @return array{name: string, email: string, mobile: ?string, shared_at: string, shared_via: string}|null */
    private function sharedContact(): ?array
    {
        if (! $this->showsContact() || $this->supplier->hidesCustomerContact()) {
            return null;
        }
        $customer = $this->eventRequest->customer;

        return [
            'name' => $customer->name,
            'email' => $customer->email,
            'mobile' => $customer->profile?->mobile_number,
            'shared_at' => $this->contact_shared_at->toIso8601String(),
            'shared_via' => $this->contact_shared_via->value,
        ];
    }

    public static function band(?string $budget): ?string
    {
        if ($budget === null) {
            return null;
        }
        $peso = fn (int $value) => '₱'.number_format($value);
        $bands = self::BUDGET_BANDS;
        for ($i = count($bands) - 1; $i >= 0; $i--) {
            if ((float) $budget >= $bands[$i]) {
                return match (true) {
                    $i === count($bands) - 1 => $peso($bands[$i]).' and up',
                    $i === 0 => 'Under '.$peso($bands[1]),
                    default => $peso($bands[$i]).'–'.$peso($bands[$i + 1] - 1),
                };
            }
        }

        return null;
    }
}
