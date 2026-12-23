<?php

namespace App\Enums;

/** State of a supplier's paid plan (MASTER_BLUEPRINT §10.4). Access also depends on the dates, see SupplierSubscription. */
enum SubscriptionStatus: string
{
    case Active = 'active';
    /** Payment failed: the plan keeps working until the grace period ends. */
    case PastDue = 'past_due';
    /** Cancelled: the plan keeps working until the end of the paid period. */
    case Cancelled = 'cancelled';
    case Expired = 'expired';
}
