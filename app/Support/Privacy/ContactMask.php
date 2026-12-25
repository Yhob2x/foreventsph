<?php

namespace App\Support\Privacy;

/**
 * Hides contact details a customer typed into free text before a supplier sees it (§8.5, BR-170/BR-171).
 * Output-only: the stored text is never changed. Emails, and phone-like runs of 7+ digits joined by spaces,
 * hyphens or parentheses (PH mobile 09xx / +639xx, landlines), or written with dots as 0917.123.4567,
 * become "[contact removed]". Dates, prices
 * with commas or decimals and guest counts stay readable.
 * Also "name (at) gmail dot com" and seven or more digits written as words.
 * shortcut: English words only, and digits mixed with words pass; add rules if real notes show them.
 */
final class ContactMask
{
    public const REPLACEMENT = '[contact removed]';

    private const EMAIL = '/[A-Z0-9._%+\-]+@[A-Z0-9\-]+(?:\.[A-Z0-9\-]+)*\.[A-Z]{2,}/i';

    // name (at) example [dot] com; name at gmail dot com; name@gmail
    private const EMAIL_IN_WORDS = '/[A-Z0-9._%+\-]+\s*(?:[(\[{]\s*at\s*[)\]}]\s*[A-Z0-9\-]+|(?:\bat\b|@)\s*(?:gmail|yahoo|ymail|hotmail|outlook|icloud)\b)(?:\s*(?:\.|[(\[{]?\s*\bdot\b\s*[)\]}]?)\s*[A-Z]{2,})*/i';

    private const PHONE_IN_WORDS = '/\b(?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)\b[\s,\-]*){7,}(?<![\s,\-])/i';

    // Dates first, so "2027-03-14" or "14/03/2027" is never read as a phone number.
    private const DATE = '#\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}/\d{1,2}/\d{2,4})\b#';

    // A '.' is not a separator, so "25000.00" stays a price; ',' neither, so "1,500,000" stays.
    private const PHONE = '/(?<![\w])\+?\(?\d(?:[ \-()]{0,3}\d){6,}/';

    // Dots only in phone-shaped groups that end in 3 + 4 digits: 0917.123.4567, +63.917.123.4567, 034.471.2345.
    private const PHONE_DOTTED = '/(?<![\w.])\+?\(?(?:63[ .\-]?)?\(?\d{2,4}\)?[ .\-]\d{3}[ .\-]?\d{4}(?!\d)/';

    public static function mask(?string $text): ?string
    {
        if ($text === null || $text === '') {
            return $text;
        }
        $dates = [];
        $text = str_replace(["\u{E000}", "\u{E001}"], '', $text); // our own date markers, never the customer's
        $text = preg_replace_callback(self::DATE, function (array $m) use (&$dates): string {
            $dates[] = $m[0];

            return "\u{E000}".(count($dates) - 1)."\u{E001}";
        }, $text);
        $text = preg_replace([self::EMAIL, self::EMAIL_IN_WORDS, self::PHONE_IN_WORDS], self::REPLACEMENT, $text);
        $text = preg_replace(self::PHONE, self::REPLACEMENT, $text);
        $text = preg_replace(self::PHONE_DOTTED, self::REPLACEMENT, $text);

        return preg_replace_callback("/\u{E000}(\d+)\u{E001}/u", fn (array $m) => $dates[(int) $m[1]], $text);
    }
}
