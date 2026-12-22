<?php

namespace App\Enums;

/**
 * A proposal's state (MASTER_BLUEPRINT §9.4, BR-182): draft → sent → viewed (customer's first open) →
 * declined | expired | withdrawn. `accepted` comes with WP-3.4; accepting is never a booking (BR-185).
 */
enum ProposalStatus: string
{
    case Draft = 'draft';
    case Sent = 'sent';
    case Viewed = 'viewed';
    case Declined = 'declined';
    case Expired = 'expired';
    case Withdrawn = 'withdrawn';

    /** With the customer and still answerable: they may decline, the supplier may withdraw, validity may lapse. */
    public const PENDING = [self::Sent, self::Viewed];
}
