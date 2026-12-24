<?php

namespace App\Enums;

/** How far an entry of the event day is, set by the people running it. */
enum EventPlanRunSheetStatus: string
{
    case Pending = 'pending';
    case InProgress = 'in_progress';
    case Done = 'done';
}
