<?php

namespace Tests\Unit;

use App\Support\VisitorAddress;
use Illuminate\Http\Request;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class VisitorAddressTest extends TestCase
{
    /** @return array<string, array{string, string}> */
    public static function addresses(): array
    {
        return [
            'IPv4 stays whole' => ['203.0.113.5', '203.0.113.5'],
            'IPv6 keeps its /64 block' => ['2001:db8:1:2:aaaa:bbbb:cccc:dddd', '2001:db8:1:2::'],
            'the next /64 block is another visitor' => ['2001:db8:1:3:aaaa:bbbb:cccc:dddd', '2001:db8:1:3::'],
            'IPv4 written as IPv6 stays whole' => ['::ffff:203.0.113.5', '::ffff:203.0.113.5'],
            'not an address' => ['unix:', 'unix:'],
        ];
    }

    #[DataProvider('addresses')]
    public function test_one_connection_has_one_address(string $ip, string $expected): void
    {
        $this->assertSame($expected, VisitorAddress::of(Request::create('/', server: ['REMOTE_ADDR' => $ip])));
    }
}
