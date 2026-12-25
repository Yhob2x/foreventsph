<?php

namespace App\Models;

use App\Enums\PaymentTransactionType;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Append-only ledger row (charge or refund) of a payment (DATABASE_DESIGN §6.9). Never updated. */
class PaymentTransaction extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'transaction_type' => PaymentTransactionType::class,
            'amount' => 'decimal:2',
            'occurred_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<SubscriptionPayment, $this> */
    public function payment(): BelongsTo
    {
        return $this->belongsTo(SubscriptionPayment::class, 'subscription_payment_id');
    }
}
