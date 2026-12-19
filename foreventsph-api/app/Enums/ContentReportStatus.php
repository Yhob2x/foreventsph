<?php

namespace App\Enums;

enum ContentReportStatus: string
{
    case Open = 'open';
    case InReview = 'in_review';
    case Actioned = 'actioned';
    case Dismissed = 'dismissed';
}
