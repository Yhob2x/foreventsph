<?php

namespace App\Enums;

/** A subscription payment (WP-4.2). Manual payments start pending until an admin confirms or rejects them. */
enum PaymentStatus: string
{
    case Pending = 'pending';
    case Confirmed = 'confirmed';
    case Failed = 'failed';
    case Refunded = 'refunded';
    case PartiallyRefunded = 'partially_refunded';
    case Void = 'void';
}
