<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * A payment for a subscription period (WP-4.2) or a featured week (WP-4.9, no subscription). Manual (OD-06): the supplier submits a GCash or bank reference,
 * an admin confirms or rejects it. `notes` are admin only. Never deleted.
 */
class SubscriptionPayment extends Model
{
    use HasPublicUlid;

    public const PURPOSE_PLAN = 'subscription';

    public const PURPOSE_WEEK = 'featured_week';

    /** The database default, so a just-created payment answers it. */
    protected $attributes = ['purpose' => self::PURPOSE_PLAN];

    protected function casts(): array
    {
        return [
            'status' => PaymentStatus::class,
            'method' => PaymentMethod::class,
            'amount' => 'decimal:2',
            'refunded_amount' => 'decimal:2',
            'period_start' => 'date',
            'period_end' => 'date',
            'confirmed_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<SupplierSubscription, $this> */
    public function subscription(): BelongsTo
    {
        return $this->belongsTo(SupplierSubscription::class, 'supplier_subscription_id');
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class)->withTrashed(); // Billing history outlives a deleted business.
    }

    /** The featured week it pays for (WP-4.9). @return HasOne<FeaturedPlacement, $this> */
    public function placement(): HasOne
    {
        return $this->hasOne(FeaturedPlacement::class)->chaperone('payment');
    }

    /** @return HasMany<PaymentTransaction, $this> */
    public function transactions(): HasMany
    {
        return $this->hasMany(PaymentTransaction::class);
    }
}
