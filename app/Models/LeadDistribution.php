<?php

namespace App\Models;

use App\Enums\ContactShareReason;
use App\Enums\LeadDeclineReason;
use App\Enums\LeadDistributionStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * One event request sent to one matched supplier (WP-3.1, §8.4). Created only by LeadMatchingService.
 * The supplier never sees the customer's contact through a lead (§8.5, BR-170).
 */
class LeadDistribution extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'status' => LeadDistributionStatus::class,
            'distributed_at' => 'datetime',
            'viewed_at' => 'datetime',
            'responded_at' => 'datetime',
            'declined_at' => 'datetime',
            'decline_reason' => LeadDeclineReason::class,
            'contact_shared_at' => 'datetime',
            'contact_shared_via' => ContactShareReason::class,
        ];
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

    /** The supplier's newest proposal for this lead (WP-3.3); at most one is not withdrawn. @return HasOne<SupplierProposal, $this> */
    public function latestProposal(): HasOne
    {
        return $this->hasOne(SupplierProposal::class)->latestOfMany();
    }
}
