<?php

namespace App\Enums;

enum SupplierStatus: string
{
    case Draft = 'draft';
    case PendingReview = 'pending_review';
    case Published = 'published';
    case Unpublished = 'unpublished';
    case Suspended = 'suspended';
    case Rejected = 'rejected';
}
