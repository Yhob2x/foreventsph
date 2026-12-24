<?php

namespace App\Enums;

/** The planners' own note of what they paid outside foreventsPh. */
enum EventPlanPaymentStatus: string
{
    case Unpaid = 'unpaid';
    case Partial = 'partial';
    case Paid = 'paid';
}
