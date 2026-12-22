<?php

namespace App\Enums;

/**
 * A lead's state (DATABASE_DESIGN `lead_distributions`, WP-3.2): delivered → viewed (first open) → declined
 * (free, FR-08); delivered/viewed → expired when the request stops being live. `responded` comes with
 * proposals (WP-3.3); `invalidated` with the refund rule (§9.6, Phase 4).
 */
enum LeadDistributionStatus: string
{
    case Delivered = 'delivered';
    case Viewed = 'viewed';
    case Declined = 'declined';
    case Expired = 'expired';

    /** States the supplier can still act on. */
    public const OPEN = [self::Delivered, self::Viewed];
}
