<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A payment for a subscription period (WP-4.2). Manual (OD-06): the supplier submits a GCash or bank reference,
 * an admin confirms or rejects it. `notes` are admin only. Never deleted.
 */
class SubscriptionPayment extends Model
{
    use HasPublicUlid;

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

    /** @return HasMany<PaymentTransaction, $this> */
    public function transactions(): HasMany
    {
        return $this->hasMany(PaymentTransaction::class);
    }
}
