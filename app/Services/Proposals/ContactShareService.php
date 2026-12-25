<?php

namespace App\Services\Proposals;

use App\Enums\ContactShareReason;
use App\Enums\LeadDistributionStatus;
use App\Enums\ProposalStatus;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\ConsentText;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\Supplier;
use App\Models\SupplierProposal;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Accepting a proposal and "Share my contact" (WP-3.4, M24, §8.5, §9.4). Both are customer-only actions on
 * their own request and the only way a supplier ever sees the customer's contact (BR-171): the grant is
 * stored on that supplier's lead with the consent wording version and time, for that supplier only.
 * Accepting is not a booking or payment (BR-185). Locks request → lead → proposal, the order ProposalService
 * uses. Audit entries and notices carry ids and states only, never contact values.
 */
class ContactShareService
{
    public const CONSENT_KEY = 'proposal.share_contact_with_supplier';

    public function __construct(private readonly AuditLogger $audit) {}

    /** sent/viewed → accepted, and the customer's contact is shared with that supplier in the same transaction. */
    public function accept(User $customer, string $proposalUlid): SupplierProposal
    {
        $consent = $this->consent();
        $requestId = SupplierProposal::query()->where('ulid', $proposalUlid)
            ->where('status', '!=', ProposalStatus::Draft)
            ->whereHas('eventRequest', fn ($q) => $q->where('customer_user_id', $customer->id))
            ->value('event_request_id');
        abort_if($requestId === null, 404);

        return DB::transaction(function () use ($customer, $proposalUlid, $requestId, $consent) {
            $request = EventRequest::query()->whereKey($requestId)->where('customer_user_id', $customer->id)->lockForUpdate()->firstOrFail();
            $proposal = SupplierProposal::query()->where('ulid', $proposalUlid)->where('event_request_id', $request->id)
                ->whereHas('supplier')->firstOrFail();
            $lead = LeadDistribution::query()->whereKey($proposal->lead_distribution_id)->lockForUpdate()->firstOrFail();
            $proposal = SupplierProposal::query()->whereKey($proposal->id)->lockForUpdate()->firstOrFail();

            if (! in_array($proposal->status, ProposalStatus::PENDING, true)) {
                throw new ApiException(409, 'PROPOSAL_NOT_PENDING', 'This proposal can no longer be accepted.');
            }
            if ($proposal->valid_until->toDateString() < LocalDate::today()) {
                throw new ApiException(409, 'PROPOSAL_EXPIRED', 'This proposal is past its valid-until date and can no longer be accepted.');
            }
            if (! $request->status->isLive()) { // BR-189
                throw new ApiException(409, 'REQUEST_NOT_OPEN', 'This event request is no longer open, so its proposals can\'t be accepted.');
            }
            // BR-188 (owner approved 2026-12-23): one accepted proposal per requested service.
            // A supplier that left foreventsPh does not keep the service.
            $taken = SupplierProposal::query()->where('event_request_id', $request->id)->where('status', ProposalStatus::Accepted)->whereHas('supplier')
                ->whereHas('lead', fn ($q) => $q->where('supplier_category_id', $lead->supplier_category_id))->exists();
            if ($taken) {
                throw new ApiException(409, 'CATEGORY_ALREADY_ACCEPTED', 'You already accepted a proposal for this service. Only one proposal per service can be accepted.');
            }

            $this->assertNotSuspended($proposal->supplier_id);

            $before = $proposal->status->value;
            $proposal->forceFill([
                'status' => ProposalStatus::Accepted,
                'accepted_at' => now(),
                'viewed_at' => $proposal->viewed_at ?? now(),
            ])->save();
            $this->audit->record('proposal.accepted', $customer, $proposal, changes: ['status' => ['before' => $before, 'after' => 'accepted']]);
            $alreadyShared = $lead->contact_shared_at !== null;
            $this->grant($lead, $customer, $consent, ContactShareReason::ProposalAccepted);

            $category = $lead->category()->value('name') ?? 'an event';
            InAppNotice::toSupplier(Supplier::query()->findOrFail($proposal->supplier_id), 'proposal.accepted', 'Proposal accepted',
                "Your proposal for {$category} was accepted".($alreadyShared ? '.' : ' — the customer shared their contact details.'), 'leads', ['lead' => $lead->ulid]);

            return $proposal->load(ProposalService::customerRelations());
        });
    }

    /** A suspended supplier must never receive new customer contact details. */
    private function assertNotSuspended(int $supplierId): void
    {
        if (Supplier::query()->whereKey($supplierId)->sharedLock()->value('status') === SupplierStatus::Suspended) {
            throw ApiException::supplierUnavailable();
        }
    }

    /** REQ-M24-03: share the contact with one supplier holding a lead on this request, without accepting anything. */
    public function share(User $customer, string $requestUlid, string $supplierSlug): LeadDistribution
    {
        $consent = $this->consent();

        return DB::transaction(function () use ($customer, $requestUlid, $supplierSlug, $consent) {
            $request = EventRequest::query()->where('ulid', $requestUlid)->where('customer_user_id', $customer->id)->lockForUpdate()->firstOrFail();
            $supplierId = Supplier::query()->where('slug', $supplierSlug)->value('id');
            $lead = LeadDistribution::query()->where('event_request_id', $request->id)->where('supplier_id', $supplierId)->lockForUpdate()->first();
            if ($lead === null) {
                throw ValidationException::withMessages(['supplier' => 'This supplier has not received your request.']);
            }
            if ($lead->contact_shared_at !== null) {
                return $lead; // already shared: keep the first consent record
            }
            if (! in_array($lead->status, LeadDistributionStatus::LIVE, true)) {
                throw new ApiException(409, 'LEAD_NOT_OPEN', 'This supplier is no longer handling your request, so your contact can\'t be shared.');
            }
            $this->assertNotSuspended($supplierId);
            $this->grant($lead, $customer, $consent, ContactShareReason::CustomerShared);
            InAppNotice::toSupplier(Supplier::query()->findOrFail($supplierId), 'lead.contact_shared', 'Contact details shared',
                'A customer shared their contact details with you. Open the lead to see them.', 'leads', ['lead' => $lead->ulid]);

            return $lead;
        });
    }

    /** First share wins: a later accept does not overwrite the consent record (the grant is irreversible). */
    private function grant(LeadDistribution $lead, User $customer, ConsentText $consent, ContactShareReason $via): void
    {
        if ($lead->contact_shared_at !== null) {
            return;
        }
        $lead->forceFill([
            'contact_shared_at' => now(),
            'contact_shared_via' => $via,
            'contact_shared_by_user_id' => $customer->id,
            'contact_share_consent_text_id' => $consent->id,
        ])->save();
        $this->audit->record('lead.contact_shared', $customer, $lead, changes: ['via' => $via->value, 'consent_text_id' => $consent->id]);
    }

    private function consent(): ConsentText
    {
        return ConsentText::current(self::CONSENT_KEY)->first()
            ?? throw ValidationException::withMessages(['consent' => 'Sharing your contact is temporarily unavailable. Please try again later.']);
    }
}
