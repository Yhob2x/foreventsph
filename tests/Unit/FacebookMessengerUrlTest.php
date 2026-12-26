<?php

namespace Tests\Unit;

use App\Support\Suppliers\FacebookMessengerUrl;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class FacebookMessengerUrlTest extends TestCase
{
    /** @return array<string, array{string, ?string}> */
    public static function links(): array
    {
        return [
            'page' => ['https://www.facebook.com/SampleCatering', 'https://m.me/SampleCatering'],
            'personal profile' => ['https://www.facebook.com/juan.sample.5', 'https://m.me/juan.sample.5'],
            'page tab' => ['https://facebook.com/sample.catering/photos', 'https://m.me/sample.catering'],
            'web host' => ['https://web.facebook.com/samplecatering', 'https://m.me/samplecatering'],
            'people link' => ['https://www.facebook.com/people/Sample-Catering/100012345678/', 'https://m.me/100012345678'],
            'people link without a number' => ['https://www.facebook.com/people/Sample-Catering/', null],
            'photo script' => ['https://www.facebook.com/photo.php?fbid=1', null],
            'permalink script' => ['https://www.facebook.com/permalink.php?story_fbid=1', null],
            'profile number' => ['https://www.facebook.com/profile.php?id=100012345678', 'https://m.me/100012345678'],
            'profile number with more' => ['https://m.facebook.com/profile.php?mibextid=abc&id=100012345678&sk=about', 'https://m.me/100012345678'],
            'profile without a number' => ['https://www.facebook.com/profile.php', null],
            'profile with a list' => ['https://www.facebook.com/profile.php?id[]=100012345678', null],
            'profile with text' => ['https://www.facebook.com/profile.php?id=100012345678/evil', null],
            'profile with a line break' => ['https://www.facebook.com/profile.php?id=100012345678%0A', null],
            'number too short' => ['https://www.facebook.com/profile.php?id=1', null],
            'mobile number' => ['https://www.facebook.com/09171234567', null],
            'group' => ['https://www.facebook.com/groups/602500000000000/', null],
            'group member' => ['https://www.facebook.com/groups/602500000000000/user/100012345678/', null],
            'group by name' => ['https://www.facebook.com/groups/sampleevents', null],
            'reel' => ['https://www.facebook.com/reel/123', null],
            'number only' => ['https://www.facebook.com/100012345678', 'https://m.me/100012345678'],
            'other site' => ['https://example.com/samplecatering', null],
        ];
    }

    #[DataProvider('links')]
    public function test_only_page_usernames_and_numbers_become_messenger_links(string $url, ?string $expected): void
    {
        $this->assertSame($expected, FacebookMessengerUrl::fromFacebookUrl($url));
    }
}
