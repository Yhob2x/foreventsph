<?php

namespace App\Enums;

enum EventPlanDocumentCategory: string
{
    case Quotation = 'quotation';
    case Contract = 'contract';
    case Receipt = 'receipt';
    case Venue = 'venue';
    case Reference = 'reference';
    case Other = 'other';
}
