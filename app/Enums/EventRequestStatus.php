<?php

namespace App\Enums;

/**
 * MASTER_BLUEPRINT §8.2 / BR-133. Phase 2 moves requests only between submitted, closed, expired,
 * cancelled and rejected_spam; draft, matching and open belong to Phase 3 matching.
 */
enum EventRequestStatus: string
{
    case Draft = 'draft';
    case Submitted = 'submitted';
    case Matching = 'matching';
    case Open = 'open';
    case Closed = 'closed';
    case Expired = 'expired';
    case Cancelled = 'cancelled';
    case RejectedSpam = 'rejected_spam';

    /** States a request is still live in: the customer may cancel, the scheduler may expire it. */
    public const LIVE = [self::Submitted, self::Matching, self::Open];

    public function isLive(): bool
    {
        return in_array($this, self::LIVE, true);
    }
}
