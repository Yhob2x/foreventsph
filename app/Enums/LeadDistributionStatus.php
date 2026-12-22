<?php

namespace App\Enums;

/**
 * A lead's state (DATABASE_DESIGN `lead_distributions`, WP-3.2): delivered → viewed (first open) → declined
 * (free, FR-08); delivered/viewed → responded when a proposal is sent (WP-3.3; back to viewed when the
 * supplier withdraws it); live leads → expired when the request stops being live. `invalidated` comes with
 * the refund rule (§9.6, Phase 4).
 */
enum LeadDistributionStatus: string
{
    case Delivered = 'delivered';
    case Viewed = 'viewed';
    case Responded = 'responded';
    case Declined = 'declined';
    case Expired = 'expired';

    /** States the supplier can still act on. */
    public const OPEN = [self::Delivered, self::Viewed];

    /** States a proposal can still be written or sent in (WP-3.3). */
    public const LIVE = [self::Delivered, self::Viewed, self::Responded];
}
