<?php

namespace App\Enums;

/** Whose turn it is in a help chat (WP-9.15). A new message from the person always makes it Waiting again. */
enum SupportThreadStatus: string
{
    case Waiting = 'waiting';
    case Answered = 'answered';
    case Closed = 'closed';
}
