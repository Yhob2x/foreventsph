<?php

namespace Tests\Unit;

use App\Enums\PromoRatio;
use App\Support\Promo\EssentialsPainter;
use App\Support\Promo\PromoContent;
use App\Support\Promo\PromoLook;
use App\Support\ShareCards\CardCanvas;
use App\Support\ShareCards\CardFont;
use ReflectionMethod;
use Tests\TestCase;

class PromoPriceTest extends TestCase
{
    public function test_an_old_price_is_smaller_and_never_split(): void
    {
        $beside = $this->fit('₱8,500 (was ₱10,000)', 600);
        $this->assertSame(['₱8,500', '(was ₱10,000)'], array_column($beside['parts'], 0));
        $this->assertGreaterThan(0, $beside['parts'][1][1]);
        $this->assertLessThan($beside['parts'][0][3], $beside['parts'][1][3]);

        $below = $this->fit('₱8,500 (was ₱10,000)', 180);
        $this->assertSame(['₱8,500', '(was ₱10,000)'], array_column($below['parts'], 0));
        $this->assertEquals(0, $below['parts'][1][1]);
        $this->assertGreaterThan(0, $below['parts'][1][2]);
        $this->assertLessThanOrEqual(180, $below['width']);
    }

    public function test_other_prices_are_set_as_plain_text(): void
    {
        $this->assertNull($this->fit('From ₱8,500', 600));
        $this->assertNull($this->fit('₱8,500 (was ₱10,000)', 40));
    }

    private function fit(string $price, float $width): ?array
    {
        $content = new PromoContent(null, null, null, $price, [], null, 'Test', null, null, [], null, [], null);
        $look = new PromoLook('#FFFFFF', '#111111', '#555555', '#0057FF', '#EEEEEE', CardFont::Serif);
        $painter = new EssentialsPainter(new CardCanvas('#FFFFFF', 1080, 1080, 1), $content, $look, PromoRatio::Square);

        return (new ReflectionMethod($painter, 'notedPrice'))->invoke($painter, $price, $width, 2, 54, 20);
    }
}
