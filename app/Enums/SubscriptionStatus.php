<?php

namespace App\Enums;

/** A supplier's paid plan period (MASTER_BLUEPRINT §10.4, WP-4.2). Only active and past_due grant the plan. */
enum SubscriptionStatus: string
{
    case PendingPayment = 'pending_payment';
    case Active = 'active';
    case PastDue = 'past_due';
    case Cancelled = 'cancelled';
    case Expired = 'expired';
}
