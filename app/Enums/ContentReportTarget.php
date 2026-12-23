<?php

namespace App\Enums;

/** Targets added per phase: supplier_review comes in Phase 5. */
enum ContentReportTarget: string
{
    case Supplier = 'supplier';
    case PortfolioItem = 'portfolio_item';
    /** Private: only the side that received it can report it (WP-2.6). */
    case InquiryMessage = 'inquiry_message';
}
