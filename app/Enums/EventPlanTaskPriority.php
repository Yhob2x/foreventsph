<?php

namespace App\Enums;

enum EventPlanTaskPriority: string
{
    case Low = 'low';
    case Normal = 'normal';
    case High = 'high';
}
