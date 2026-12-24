<?php

namespace App\Support;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\IpUtils;

/**
 * The address that limits and visitor counts use. An IPv6 connection owns a whole /64 block and can change address
 * inside it for every request, so the block counts as one visitor. IPv4 addresses stay whole.
 */
final class VisitorAddress
{
    public static function of(Request $request): string
    {
        $ip = (string) $request->ip();

        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) ? IpUtils::anonymize($ip, 0, 8) : $ip;
    }
}
