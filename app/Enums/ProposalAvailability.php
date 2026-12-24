<?php

namespace App\Enums;

/** What the supplier says about the event date. Their word at that moment, never a reservation. */
enum ProposalAvailability: string
{
    case Available = 'available';
    case NeedsConfirmation = 'needs_confirmation';
}
