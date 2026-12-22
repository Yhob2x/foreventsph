<?php

namespace App\Enums;

enum ContentReportReason: string
{
    case Copyright = 'copyright';
    case Impersonation = 'impersonation';
    case Inappropriate = 'inappropriate';
    case Spam = 'spam';
    case Fraud = 'fraud';
    case Other = 'other';
}
