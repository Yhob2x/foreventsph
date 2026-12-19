<?php

namespace App\Enums;

enum InquiryStatus: string
{
    case New = 'new';
    case Viewed = 'viewed';
    case Responded = 'responded';
    case Closed = 'closed';
}
