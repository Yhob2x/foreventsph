<?php

namespace App\Enums;

/**
 * Why a considered candidate was or was not selected (`lead_matches.exclusion_reason`, BR-156). Names follow
 * DATABASE_DESIGN where it has one; `guests` and `entitlement` cover WP-3.1 filters the design predates.
 */
enum LeadMatchReason: string
{
    case NotPublished = 'not_published';
    case NobodyToAnswer = 'nobody_to_answer'; // every member's account is suspended or closed
    case Location = 'location';
    case Unavailable = 'unavailable'; // marked the event date as taken (BR-097)
    case NotVerified = 'not_verified';
    case Budget = 'budget';
    case Guests = 'guests';
    case Entitlement = 'entitlement';
    case AlreadyHolding = 'already_holding';
    case LeadCap = 'lead_cap';       // the supplier's monthly cap
    case SameOwner = 'same_owner';   // another business of this owner has the place (BR-160)
    case CapReached = 'cap_reached'; // this category already has N suppliers
}
