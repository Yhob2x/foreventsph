<?php

namespace App\Enums;

enum InquiryOutcome: string
{
    case Booked = 'booked';
    case NotBooked = 'not_booked';
    case NoResponse = 'no_response';
    case Spam = 'spam';
}
