<?php

namespace App\Enums;

/**
 * A proposal's state (MASTER_BLUEPRINT §9.4, BR-182): draft → sent → viewed (customer's first open) →
 * accepted | declined | expired | withdrawn. Accepting (WP-3.4) is never a booking or payment (BR-185). The
 * supplier can still withdraw until the event date; the customer is told and can accept another (BR-187, WP-9.14).
 */
enum ProposalStatus: string
{
    case Draft = 'draft';
    case Sent = 'sent';
    case Viewed = 'viewed';
    case Accepted = 'accepted';
    case Declined = 'declined';
    case Expired = 'expired';
    case Withdrawn = 'withdrawn';

    /** With the customer and still answerable: they may decline, the supplier may withdraw, validity may lapse. */
    public const PENDING = [self::Sent, self::Viewed];

    /** An offer that still stands: waiting, or accepted. */
    public const STANDING = [self::Sent, self::Viewed, self::Accepted];
}
