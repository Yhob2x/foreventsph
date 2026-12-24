<?php

namespace App\Enums;

enum EventPlanMilestoneKind: string
{
    case Milestone = 'milestone';
    case SupplierDeadline = 'supplier_deadline';
    case Payment = 'payment';
    case FollowUp = 'follow_up';

    /** Payments and follow-ups describe private dealings, so they never leave the plan. */
    public const PUBLISHABLE = [self::Milestone, self::SupplierDeadline];
}
