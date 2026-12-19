<?php

namespace App\Enums;

/** Targets added per phase: inquiry_message (Phase 2), supplier_review (Phase 5). */
enum ContentReportTarget: string
{
    case Supplier = 'supplier';
    case PortfolioItem = 'portfolio_item';
}
