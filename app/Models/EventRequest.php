<?php

namespace App\Models;

use App\Casts\ClockTime;
use App\Enums\EventRequestStatus;
use App\Enums\LeadDistributionStatus;
use App\Enums\LeadMatchReason;
use App\Enums\ProposalStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Collection;

/**
 * A customer's multi-category event request (WP-2.5). Event details and the customer's contact are
 * private (BR-138): only the customer and admins see them. Since WP-3.1 matched suppliers receive a
 * lead (`leadDistributions`); they never see the customer's contact through it (§8.5).
 */
class EventRequest extends Model
{
    use HasPublicUlid, SoftDeletes;

    /**
     * WP-3.2: once a request is cancelled, closed, expired, rejected or deleted, its live leads expire.
     * WP-3.3: so do its unanswered proposals, so none can be sent or accepted later (BR-189).
     */
    protected static function booted(): void
    {
        static::updated(function (EventRequest $request): void {
            if ($request->wasChanged('status') && ! $request->status->isLive()) {
                $request->expireOpenLeads();
            }
        });
        static::deleted(fn (EventRequest $request) => $request->expireOpenLeads());
    }

    public function expireOpenLeads(): void
    {
        $this->leadDistributions()->whereIn('status', LeadDistributionStatus::LIVE)
            ->update(['status' => LeadDistributionStatus::Expired->value, 'updated_at' => now()]);
        SupplierProposal::query()->where('event_request_id', $this->id)
            ->whereIn('status', [ProposalStatus::Draft, ...ProposalStatus::PENDING])
            ->update(['status' => ProposalStatus::Expired->value, 'expired_at' => now(), 'updated_at' => now()]);
    }

    protected function casts(): array
    {
        return [
            'event_date' => 'date',
            'event_time' => ClockTime::class,
            'budget_total' => 'decimal:2',
            'status' => EventRequestStatus::class,
            'consent_given_at' => 'datetime',
            'matched_at' => 'datetime',
            'open_to_applications' => 'boolean',
            'applications_consent_given_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'customer_user_id');
    }

    /** The event plan it was sent from (WP-6.6). Never shown to suppliers or admins. @return BelongsTo<EventPlan, $this> */
    public function eventPlan(): BelongsTo
    {
        return $this->belongsTo(EventPlan::class);
    }

    /** @return BelongsTo<EventType, $this> */
    public function eventType(): BelongsTo
    {
        return $this->belongsTo(EventType::class);
    }

    /** @return BelongsTo<Location, $this> */
    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    /** @return BelongsTo<ConsentText, $this> */
    public function consentText(): BelongsTo
    {
        return $this->belongsTo(ConsentText::class);
    }

    /** Requested service categories. @return BelongsToMany<SupplierCategory, $this> */
    public function categories(): BelongsToMany
    {
        return $this->belongsToMany(SupplierCategory::class, 'event_request_services')->withTimestamps()->orderBy('event_request_services.id');
    }

    /** Suppliers this request was sent to (WP-3.1). @return HasMany<LeadDistribution, $this> */
    public function leadDistributions(): HasMany
    {
        return $this->hasMany(LeadDistribution::class);
    }

    /** Leads the customer knows of: matched suppliers, and applicants who sent an offer (WP-8.1). @return HasMany<LeadDistribution, $this> */
    public function knownLeads(): HasMany
    {
        return $this->leadDistributions()->where(fn (Builder $q) => $q->matched()->orWhere(fn (Builder $o) => $o->withOffer()->whereHas('supplier')));
    }

    /** Other requested services a supplier holding this request also fits: it gets one lead, not one per service. @return HasMany<LeadMatch, $this> */
    public function alsoFits(): HasMany
    {
        return $this->leadMatches()->where('exclusion_reason', LeadMatchReason::AlreadyHolding);
    }

    /** Services no supplier was found for, once matching has run (BR-158). @return Collection<int, SupplierCategory> */
    public function unmatchedCategories(): Collection
    {
        return $this->matched_at === null ? new Collection : $this->categories->filter(fn (SupplierCategory $category) => $this->leadsFor($category)->isEmpty())->values();
    }

    /** Services every supplier that was asked has declined. @return Collection<int, SupplierCategory> */
    public function declinedCategories(): Collection
    {
        return $this->categories->filter(function (SupplierCategory $category): bool {
            $leads = $this->leadsFor($category);

            return $leads->isNotEmpty() && $leads->every(fn (LeadDistribution $lead) => $lead->status === LeadDistributionStatus::Declined);
        })->values();
    }

    /** @return Collection<int, LeadDistribution> */
    private function leadsFor(SupplierCategory $category): Collection
    {
        $also = $this->alsoFits->where('supplier_category_id', $category->id)->pluck('supplier_id');

        return $this->knownLeads->filter(fn (LeadDistribution $lead) => $lead->supplier_category_id === $category->id || $also->contains($lead->supplier_id));
    }

    /** Every candidate considered (WP-3.2, admins only). @return HasMany<LeadMatch, $this> */
    public function leadMatches(): HasMany
    {
        return $this->hasMany(LeadMatch::class);
    }
}
