<?php

namespace App\Enums;

/** Where the event is held. */
enum EventPlanSetting: string
{
    case Indoor = 'indoor';
    case Outdoor = 'outdoor';
    case Both = 'both';
}
