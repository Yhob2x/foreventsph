<?php

namespace App\Enums;

/** Album credit lifecycle (WP-2.17): only Accepted shows publicly. */
enum CollaboratorStatus: string
{
    case Pending = 'pending';
    case Accepted = 'accepted';
    case Declined = 'declined';
    case Removed = 'removed';
}
