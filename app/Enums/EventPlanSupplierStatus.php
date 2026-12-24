<?php

namespace App\Enums;

/** Where the planners stand with a supplier. A planning note only: `Selected` is never a booking. */
enum EventPlanSupplierStatus: string
{
    case Suggested = 'suggested';
    case Shortlisted = 'shortlisted';
    case Contacted = 'contacted';
    case Quoted = 'quoted';
    case Selected = 'selected';
    case Rejected = 'rejected';
    case Unavailable = 'unavailable';

    /** Statuses that no longer cover the need for a supplier. */
    public const CLOSED = [self::Rejected, self::Unavailable];
}
