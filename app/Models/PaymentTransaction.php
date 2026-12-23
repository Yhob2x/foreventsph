<?php

namespace App\Models;

use App\Enums\PaymentTransactionType;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;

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
}
