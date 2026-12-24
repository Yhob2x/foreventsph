<?php

namespace App\Enums;

/** The planners' own note of an invitation and its answer. foreventsPh never contacts guests. */
enum EventPlanGuestReply: string
{
    case NotInvited = 'not_invited';
    case Invited = 'invited';
    case Attending = 'attending';
    case Maybe = 'maybe';
    case Declined = 'declined';
}
