<?php

namespace App\Support\ContentStudio;

/**
 * Words a post may not use, because nothing recorded can prove them (owner request 2026-12-27): views and inquiries
 * say what people looked at, not who is good. The name "Best of foreventsPh" and "Best of <month>" are existing lists.
 */
final class ClaimCheck
{
    private const CLAIMS = '/\b(best(?! of (foreventsph|the month|january|february|march|april|may|june|july|august|september|october|november|december)\b| practice| time\b| day\b| way\b| wishes\b)|(most|highly|more) trusted|(highest|top|best)[ -]?(rated|rating|quality)|number (one|1)|no\. ?1\b|guaranteed?|cheapest|lowest price|unbeatable|world[ -]class|award[ -]winning)\b|#1(?!\w)/iu';

    /** The claim found, or null. */
    public static function find(?string $text): ?string
    {
        return $text !== null && preg_match(self::CLAIMS, $text, $match) === 1 ? trim($match[0]) : null;
    }

    public static function message(string $claim): string
    {
        return "\"{$claim}\" is a claim foreventsPh cannot prove. Say what was counted or what people can do instead.";
    }
}
