<?php

namespace App\Enums;

/** A matched lead's state (WP-3.1). WP-3.2 (lead inbox) adds the supplier's viewed/declined/responded states. */
enum LeadDistributionStatus: string
{
    case Sent = 'sent';
}
