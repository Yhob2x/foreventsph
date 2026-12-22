<?php

namespace App\Enums;

/** Why a customer's contact became visible to one supplier (WP-3.4, §8.5, BR-171). Only customer actions. */
enum ContactShareReason: string
{
    case ProposalAccepted = 'proposal_accepted';
    case CustomerShared = 'customer_shared';
}
