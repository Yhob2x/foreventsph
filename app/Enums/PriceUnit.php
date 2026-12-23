<?php

namespace App\Enums;

enum PriceUnit: string
{
    case PerEvent = 'per_event';
    case PerHour = 'per_hour';
    case PerDay = 'per_day';
    case PerHead = 'per_head';
    case PerItem = 'per_item';
    case PerSet = 'per_set';
    case PerTrip = 'per_trip';
}
