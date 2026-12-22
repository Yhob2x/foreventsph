<?php

namespace App\Http\Resources;

use App\Enums\ProposalStatus;
use App\Enums\VerificationStatus;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Http\Resources\Supplier\SupplierProposalResource;
use App\Models\SupplierProposal;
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
            'category' => $category === null ? null : ['slug' => $category->slug, 'name' => $category->name],
            'supplier' => [
                'name' => $supplier->name,
                'slug' => $supplier->slug,
                'logo_url' => PublicSupplierResource::publicMediaUrl($supplier->logo),
                'verified' => $supplier->verification_status === VerificationStatus::Verified,
            ],
            'title' => $this->title,
            'summary' => $this->summary,
            'items' => SupplierProposalResource::items($this->resource),
            'total_amount' => $this->total_amount,
            'currency' => 'PHP',
            'valid_until' => $this->valid_until->toDateString(),
            'terms_note' => $this->terms_note,
            'sent_at' => $this->sent_at?->toIso8601String(),
            'viewed_at' => $this->viewed_at?->toIso8601String(),
            'declined_at' => $this->declined_at?->toIso8601String(),
            'decline_reason' => $this->decline_reason,
        ];
    }
}
