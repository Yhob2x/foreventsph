<?php

namespace App\Models;

use App\Enums\ContactShareReason;
use App\Enums\EventRequestStatus;
use App\Enums\InquiryMessageSender;
use App\Enums\LeadDeclineReason;
use App\Enums\LeadDistributionStatus;
use App\Enums\LeadSource;
use App\Enums\ProposalStatus;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * One event request with one supplier: matched (WP-3.1, §8.4, LeadMatchingService) or applied (WP-8.1, OpenJobService).
 * The supplier never sees the customer's contact through a lead (§8.5, BR-170).
 */
class LeadDistribution extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'status' => LeadDistributionStatus::class,
            'source' => LeadSource::class,
            'distributed_at' => 'datetime',
            'viewed_at' => 'datetime',
            'responded_at' => 'datetime',
            'declined_at' => 'datetime',
            'decline_reason' => LeadDeclineReason::class,
            'contact_shared_at' => 'datetime',
            'contact_shared_via' => ContactShareReason::class,
        ];
    }

    /**
     * Leads that count for the monthly cap and, when matched, the response rate. Not those of a request an admin marked spam,
     * nor of one the customer cancelled before a proposal was sent: fake or withdrawn requests must not cost a supplier
     * anything. An application counts once it is sent.
     */
    public function scopeCounted(Builder $query): void
    {
        $requests = fn (EventRequestStatus $status) => EventRequest::withTrashed()->select('id')->where('status', $status);
        $query->whereNotIn('event_request_id', $requests(EventRequestStatus::RejectedSpam))
            ->where(fn (Builder $q) => $q->whereNotIn('event_request_id', $requests(EventRequestStatus::Cancelled))
                ->orWhere(fn (Builder $o) => $o->withOffer()))
            ->where(fn (Builder $q) => $q->matched()->orWhere(fn (Builder $o) => $o->withOffer()));
    }

    /** Sent to the supplier by matching. Analytics, points and matching places count these only: applications are chosen, not received. */
    public function scopeMatched(Builder $query): void
    {
        $query->where($query->qualifyColumn('source'), LeadSource::Matched);
    }

    /** The supplier sent a proposal, whatever became of it. */
    public function scopeWithOffer(Builder $query): void
    {
        $query->whereHas('proposals', fn (Builder $q) => $q->whereNotNull('sent_at'));
    }

    /** @return BelongsTo<EventRequest, $this> */
    public function eventRequest(): BelongsTo
    {
        return $this->belongsTo(EventRequest::class);
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<SupplierCategory, $this> */
    public function category(): BelongsTo
    {
        return $this->belongsTo(SupplierCategory::class, 'supplier_category_id');
    }

    /** The consent wording the customer agreed to when sharing their contact (WP-3.4). @return BelongsTo<ConsentText, $this> */
    public function shareConsentText(): BelongsTo
    {
        return $this->belongsTo(ConsentText::class, 'contact_share_consent_text_id');
    }

    /** @return HasMany<SupplierProposal, $this> */
    public function proposals(): HasMany
    {
        return $this->hasMany(SupplierProposal::class);
    }

    /** The supplier's newest proposal for this lead (WP-3.3); at most one is not withdrawn. @return HasOne<SupplierProposal, $this> */
    public function latestProposal(): HasOne
    {
        return $this->hasOne(SupplierProposal::class)->latestOfMany();
    }

    /** The newest proposal the customer was sent; a later draft does not count. @return HasOne<SupplierProposal, $this> */
    public function latestOffer(): HasOne
    {
        return $this->hasOne(SupplierProposal::class)->ofMany(['id' => 'max'], fn (Builder $q) => $q->whereNotNull('sent_at'));
    }

    /** Whether the supplier may see the customer's contact details: they were shared, the customer did not leave since, and the supplier did not withdraw the offer they were shared for (WP-9.14). */
    public function showsContact(): bool
    {
        $backedOut = $this->contact_shared_via === ContactShareReason::ProposalAccepted && $this->latestOffer?->status !== ProposalStatus::Accepted;
        $customer = $this->contact_shared_at === null || $backedOut ? null : $this->eventRequest?->customer;

        return $customer !== null && $customer->status === UserStatus::Active && $customer->deletion_requested_at === null;
    }

    /** Messages about the supplier's offers for this request (WP-8.3). @return HasMany<InquiryMessage, $this> */
    public function messages(): HasMany
    {
        return $this->hasMany(InquiryMessage::class);
    }

    /**
     * Whether either side may still write: while the newest offer stands, or only its date passed and the request is still
     * open (a question can lead to a new offer). Not after it was declined or withdrawn, nor when one side is gone.
     */
    public function acceptsMessages(): bool
    {
        $offer = $this->latestOffer?->status;

        return (in_array($offer, ProposalStatus::STANDING, true) || ($offer === ProposalStatus::Expired && $this->eventRequest?->status->isLive()))
            && $this->eventRequest?->customer?->status === UserStatus::Active
            && $this->supplier !== null && $this->supplier->status !== SupplierStatus::Suspended;
    }

    /** Loads what threadSummary() needs, counting unread messages for the side that reads the list. */
    public function scopeWithThread(Builder $query, InquiryMessageSender $reader): void
    {
        $query->with(['latestOffer', 'supplier', 'eventRequest.customer'])->withCount([
            'messages as thread_total',
            'messages as thread_unread' => fn (Builder $q) => $q->where('sender_role', $reader->other())->whereNull('read_at'),
        ]);
    }

    /** @return array{total: int, unread: int, can_send: bool}|null null before the first offer, and when nobody wrote and nobody can */
    public function threadSummary(): ?array
    {
        $open = $this->acceptsMessages();

        return $open || $this->thread_total > 0 ? ['total' => $this->thread_total, 'unread' => $this->thread_unread, 'can_send' => $open] : null;
    }
}
