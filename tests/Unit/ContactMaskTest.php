<?php

namespace Tests\Unit;

use App\Support\Privacy\ContactMask;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** WP-3.3: contact details in lead notes are hidden from suppliers on output (§8.5). */
class ContactMaskTest extends TestCase
{
    /** @return array<string, array{string, string}> */
    public static function masked(): array
    {
        $x = ContactMask::REPLACEMENT;

        return [
            'mobile plain' => ['Text me 09175550123 please', "Text me {$x} please"],
            'mobile spaced' => ['Call 0917 555 0123.', "Call {$x}."],
            'mobile dashed' => ['0917-555-0123', $x],
            'international' => ['+63 917 555 0123 or +639175550123', "{$x} or {$x}"],
            'landline with area code' => ['Office (034) 471-2345', "Office {$x}"],
            'local landline' => ['Landline 471-2345 only', "Landline {$x} only"],
            'mobile dotted' => ['Text 0917.123.4567 now', "Text {$x} now"],
            'international dotted' => ['+63.917.123.4567', $x],
            'landline dotted' => ['034.471.2345', $x],
            'marker characters' => ["a\u{E000}9\u{E001}b", 'a9b'],
            'email' => ['Mail bea.secret+events@mail.example.co.ph now', "Mail {$x} now"],
            'email with (at)' => ['Write bea.secret (at) example [dot] com today', "Write {$x} today"],
            'email in words' => ['Write bea.secret at gmail dot com today', "Write {$x} today"],
            'email cut short' => ['bea.secret@gmail please', "{$x} please"],
            'mobile in words' => ['Call zero nine one seven, five five five zero one two three please', "Call {$x} please"],
            'email upper' => ['BEA@EXAMPLE.COM', $x],
        ];
    }

    #[DataProvider('masked')]
    public function test_contact_details_are_replaced(string $input, string $expected): void
    {
        $this->assertSame($expected, ContactMask::mask($input));
    }

    public function test_ordinary_numbers_stay_readable(): void
    {
        $text = '150 guests on 2027-03-14 (or 14/03/2027), budget ₱25,000 to ₱1,500,000, about P25000.00 or 1250.50, on 14.03.2027, from 3:00 pm, 2 cakes, two or three hosts, one to six tables, lunch at the hall, dance at 7.';
        $this->assertSame($text, ContactMask::mask($text));
        $this->assertSame('Event 2027-03-14, call '.ContactMask::REPLACEMENT, ContactMask::mask('Event 2027-03-14, call 09175550123'));
        $this->assertNull(ContactMask::mask(null));
    }
}
