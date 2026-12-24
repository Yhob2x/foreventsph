<?php

namespace App\Enums;

/** Targets added per phase: supplier_review comes in Phase 5. */
enum ContentReportTarget: string
{
    case Supplier = 'supplier';
    case PortfolioItem = 'portfolio_item';
    /** Private: only the side that received it can report it (WP-2.6). */
    case InquiryMessage = 'inquiry_message';
    /** A published event plan (WP-6.1), by its public slug. */
    case EventPlan = 'event_plan';
}
