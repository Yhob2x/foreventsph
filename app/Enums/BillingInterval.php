<?php

namespace App\Enums;

/** Billing period of a subscription (§10.4). */
enum BillingInterval: string
{
    case Monthly = 'monthly';
    case Annual = 'annual';
}
