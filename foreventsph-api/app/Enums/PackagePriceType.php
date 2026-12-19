<?php

namespace App\Enums;

enum PackagePriceType: string
{
    case Fixed = 'fixed';
    case StartingAt = 'starting_at';
    case Range = 'range';
    case OnRequest = 'on_request';
}
