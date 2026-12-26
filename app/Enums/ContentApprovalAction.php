<?php

namespace App\Enums;

/** Steps of a post's review, kept in content_approvals. */
enum ContentApprovalAction: string
{
    case Submitted = 'submitted';
    case Returned = 'returned';
    case Approved = 'approved';
    case Reopened = 'reopened';
}
