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
            'page tab' => ['https://facebook.com/sample.catering/photos', 'https://m.me/sample.catering'],
            'web host' => ['https://web.facebook.com/samplecatering', 'https://m.me/samplecatering'],
            'people link' => ['https://www.facebook.com/people/Sample-Catering/100012345678/', null],
            'photo script' => ['https://www.facebook.com/photo.php?fbid=1', null],
            'permalink script' => ['https://www.facebook.com/permalink.php?story_fbid=1', null],
            'profile script' => ['https://www.facebook.com/profile.php?id=1', null],
            'reel' => ['https://www.facebook.com/reel/123', null],
            'number only' => ['https://www.facebook.com/100012345678', null],
            'other site' => ['https://example.com/samplecatering', null],
        ];
    }

    #[DataProvider('links')]
    public function test_only_page_usernames_become_messenger_links(string $url, ?string $expected): void
    {
        $this->assertSame($expected, FacebookMessengerUrl::fromFacebookUrl($url));
    }
}
