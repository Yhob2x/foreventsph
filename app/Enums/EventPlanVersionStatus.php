<?php

namespace App\Enums;

/** Review state of one published snapshot. */
enum EventPlanVersionStatus: string
{
    /** Unlisted versions go live without a review. */
    case Unreviewed = 'unreviewed';
    case Pending = 'pending';
    case Approved = 'approved';
    case Rejected = 'rejected';
    /** Replaced by a newer submission, or unpublished before a decision. */
    case Withdrawn = 'withdrawn';
}
