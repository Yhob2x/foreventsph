<?php

namespace App\Enums;

enum PortfolioItemVisibility: string
{
    case Visible = 'visible';
    case Hidden = 'hidden';
    case HiddenByPlan = 'hidden_by_plan';
}
