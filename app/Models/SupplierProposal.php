<?php

namespace App\Models;

use App\Enums\ProposalStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A supplier's proposal answering one lead (WP-3.3, §9.4). Written only by ProposalService; the total is
 * the server-side sum of its items (BR-183). Sending one never reveals the customer's contact (BR-171).
 */
class SupplierProposal extends Model
{
    use HasPublicUlid, SoftDeletes;

    protected function casts(): array
    {
        return [
            'status' => ProposalStatus::class,
            'total_amount' => 'decimal:2',
            'valid_until' => 'date',
            'sent_at' => 'datetime',
            'viewed_at' => 'datetime',
            'accepted_at' => 'datetime',
            'declined_at' => 'datetime',
            'withdrawn_at' => 'datetime',
            'expired_at' => 'datetime',
        ];
    }

    /** @return HasMany<ProposalItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(ProposalItem::class)->orderBy('sort_order')->orderBy('id');
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<LeadDistribution, $this> */
    public function lead(): BelongsTo
    {
        return $this->belongsTo(LeadDistribution::class, 'lead_distribution_id');
    }

    /** @return BelongsTo<EventRequest, $this> */
    public function eventRequest(): BelongsTo
    {
        return $this->belongsTo(EventRequest::class);
    }
}
