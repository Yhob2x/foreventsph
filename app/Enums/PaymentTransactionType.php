<?php

namespace App\Enums;

/** Append-only money movement on a payment (DATABASE_DESIGN §6.9). */
enum PaymentTransactionType: string
{
    case Charge = 'charge';
    case Refund = 'refund';
}
