<?php

namespace App\Enums;

/** How a supplier got a lead: matching picked them, or they applied to an open job (WP-8.1). */
enum LeadSource: string
{
    case Matched = 'matched';
    case Applied = 'applied';
}
