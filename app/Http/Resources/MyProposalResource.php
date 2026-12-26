<?php

namespace App\Http\Resources;

use App\Enums\LeadDistributionStatus;
use App\Enums\LeadSource;
use App\Enums\ProposalStatus;
use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Http\Resources\Supplier\SupplierProposalResource;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierProposal;
use App\Services\EventPlans\EventPlanSnapshot;
use App\Support\LocalDate;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A proposal on the customer's own event request (WP-3.3). The supplier appears as a public card only
 * (name, slug, logo, verified): never its members, private contact or internal ids.
 *
 * @mixin SupplierProposal
 */
class MyProposalResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $supplier = $this->supplier;
        $category = $this->lead?->category;

        return [
            'id' => $this->ulid,
            'event_request_id' => $this->eventRequest->ulid,
            'status' => $this->status->value,
            'can_decline' => in_array($this->status, ProposalStatus::PENDING, true),
            'can_accept' => $this->canAccept(),
            // Whether this supplier can see the customer's contact (WP-3.4); never the contact itself here.
            'contact_shared_at' => $this->lead?->showsContact() ? $this->lead->contact_shared_at->toIso8601String() : null,
            'can_share_contact' => $supplier->status !== SupplierStatus::Suspended && $this->lead !== null && $this->lead->contact_shared_at === null
                && in_array($this->lead->status, LeadDistributionStatus::LIVE, true),
            'category' => $category === null ? null : ['slug' => $category->slug, 'name' => $category->name],
            'supplier' => [
                'name' => $supplier->name,
                'slug' => $supplier->slug,
                'listed' => $this->resource->getAttributes()['supplier_listed'] ?? Supplier::query()->publiclyEligible()->whereKey($supplier->id)->exists(), // without this the profile link is a 404
                'logo_url' => PublicSupplierResource::publicMediaUrl($supplier->logo),
                'verified' => $supplier->verification_status === VerificationStatus::Verified,
            ],
            // From a supplier who applied, not one matching picked (WP-8.1).
            'applied' => $this->lead?->source === LeadSource::Applied,
            // Messages with this supplier about the request (WP-8.3).
            'thread' => $this->lead?->threadSummary(),
            'title' => $this->title,
            'summary' => $this->summary,
            'exclusions' => $this->exclusions,
            'availability' => $this->availability?->value,
            // The supplier's own work, while it is public (ProposalService::forCustomer).
            'photos' => $this->portfolioItems->map(fn (PortfolioItem $photo) => EventPlanSnapshot::photo($photo))->all(),
            'items' => SupplierProposalResource::items($this->resource),
            'total_amount' => $this->total_amount,
            'currency' => 'PHP',
            'valid_until' => $this->valid_until->toDateString(),
            'terms_note' => $this->terms_note,
            'sent_at' => $this->sent_at?->toIso8601String(),
            'viewed_at' => $this->viewed_at?->toIso8601String(),
            'accepted_at' => $this->accepted_at?->toIso8601String(),
            'declined_at' => $this->declined_at?->toIso8601String(),
            'decline_reason' => $this->decline_reason,
        ];
    }

    /** The same checks ContactShareService::accept makes (BR-184, BR-189, BR-188, owner approved 2026-12-23). */
    private function canAccept(): bool
    {
        return in_array($this->status, ProposalStatus::PENDING, true)
            && $this->valid_until->toDateString() >= LocalDate::today()
            && $this->eventRequest->status->isLive()
            && $this->supplier->status !== SupplierStatus::Suspended
            && ! ($this->resource->getAttributes()['accepted_in_category'] ?? SupplierProposal::query()->where('event_request_id', $this->event_request_id)->where('status', ProposalStatus::Accepted)->whereHas('supplier')
                ->whereHas('lead', fn ($q) => $q->where('supplier_category_id', $this->lead?->supplier_category_id))->exists());
    }
}
