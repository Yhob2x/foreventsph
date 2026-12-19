<?php

namespace App\Enums;

enum ModerationStatus: string
{
    case Approved = 'approved';
    case Flagged = 'flagged';
    case Removed = 'removed';
}
