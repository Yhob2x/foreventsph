<?php

namespace App\Enums;

/** Optional reason a supplier gives when declining a lead (WP-3.2). Declining is always free (FR-08, §2.2). */
enum LeadDeclineReason: string
{
    case NotAvailable = 'not_available';
    case OutsideArea = 'outside_area';
    case BudgetTooLow = 'budget_too_low';
    case NotAFit = 'not_a_fit';
    case Other = 'other';
}
