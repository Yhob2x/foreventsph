<?php

namespace App\Enums;

/** Set by admins only; the person does not see it (WP-9.18). Listed from least to most urgent. */
enum SupportPriority: string
{
    case Low = 'low';
    case Normal = 'normal';
    case High = 'high';
    case Urgent = 'urgent';
}
