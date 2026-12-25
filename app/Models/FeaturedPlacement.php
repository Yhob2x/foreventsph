<?php

namespace App\Models;

use App\Enums\FeaturedLabel;
use App\Enums\PaymentStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A labeled paid placement window (WP-4.4, P4-7). Shown apart from organic results, never mixed in. Rows are history. */
class FeaturedPlacement extends Model
{
    use HasPublicUlid;

    public const SLOT = 'search_top';

    /** Most placements shown, and most allowed at once for one category and place. */
    public const MAX = 3;

    protected function casts(): array
    {
        return [
            'label' => FeaturedLabel::class,
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'booked_at' => 'datetime',
            'missed_notified_at' => 'datetime',
            'reported_at' => 'datetime',
            'refund_requested_at' => 'datetime',
        ];
    }

    public function scopeLiveAt(Builder $query, \DateTimeInterface $at): void
    {
        $query->where('starts_at', '<=', $at)->where('ends_at', '>', $at);
    }

    /** Uses one of the places: given by an admin, a booked week, or a week held while its payment waits (WP-4.9). */
    public function scopeTakesPlace(Builder $query): void
    {
        $query->where(fn (Builder $q) => $q->whereNull('subscription_payment_id')->orWhereNotNull('booked_at')
            ->orWhere(fn (Builder $q) => $q->where('starts_at', '>', now())->whereHas('payment', fn (Builder $p) => $p->where('status', PaymentStatus::Pending))));
    }

    /** Bought by the supplier, not given by an admin. */
    public function isWeek(): bool
    {
        return $this->subscription_payment_id !== null;
    }

    /**
     * Where a bought week stands; null for a place an admin gave. `rebook`: it did not run or was cancelled by us, so the
     * supplier chooses another week or a refund. `closed`: withdrawn, rejected or refunded.
     */
    public function weekState(): ?string
    {
        return match (true) {
            ! $this->isWeek() => null,
            $this->booked_at !== null => $this->starts_at->isFuture() ? 'booked' : ($this->ends_at->isFuture() ? 'running' : 'ended'),
            $this->payment->status === PaymentStatus::Pending && $this->starts_at->isFuture() => 'waiting',
            in_array($this->payment->status, [PaymentStatus::Pending, PaymentStatus::Confirmed, PaymentStatus::PartiallyRefunded], true) => 'rebook',
            default => 'closed',
        };
    }

    /** @return BelongsTo<SubscriptionPayment, $this> */
    public function payment(): BelongsTo
    {
        return $this->belongsTo(SubscriptionPayment::class, 'subscription_payment_id');
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class)->withTrashed(); // The admin list still names a deleted business.
    }

    /** @return BelongsTo<SupplierCategory, $this> */
    public function category(): BelongsTo
    {
        return $this->belongsTo(SupplierCategory::class, 'supplier_category_id');
    }

    /** @return BelongsTo<Location, $this> */
    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }
}
