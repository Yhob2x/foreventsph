<?php

namespace App\Enums;

/** What a support ticket is about (WP-9.18). */
enum SupportCategory: string
{
    case Account = 'account';
    case Profile = 'profile';
    case Verification = 'verification';
    case Services = 'services';
    case Portfolio = 'portfolio';
    case Subscription = 'subscription';
    case Billing = 'billing';
    case Technical = 'technical';
    case Problem = 'problem';
    case Other = 'other';
}
