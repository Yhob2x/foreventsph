<?php

namespace App\Enums;

enum EventPlanVisibility: string
{
    case Private = 'private';
    /** Anyone with the link; never listed. */
    case Unlisted = 'unlisted';
    /** Listed in Discover Event Plans after an admin approves it. */
    case Public = 'public';
}
