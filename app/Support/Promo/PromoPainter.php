<?php

namespace App\Support\Promo;

use App\Enums\PromoComposition;
use App\Enums\PromoRatio;
use App\Support\ShareCards\CardCanvas;
use App\Support\ShareCards\CardFont;
use Illuminate\Support\Str;

/**
 * Base of the template painters: shared pieces every layout needs. Coordinates are pixels of the final picture
 * (PromoRatio::size()). A layout must work in all three shapes, with long or missing texts and without photos.
 */
abstract class PromoPainter
{
    protected readonly float $w;

    protected readonly float $h;

    final public function __construct(
        protected readonly CardCanvas $c,
        protected readonly PromoContent $content,
        protected readonly PromoLook $look,
        protected readonly PromoRatio $ratio,
    ) {
        [$this->w, $this->h] = $ratio->size();
    }

    final public function paint(PromoComposition $composition): void
    {
        $this->{Str::camel($composition->value)}();
    }

    protected function wide(): bool
    {
        return $this->ratio === PromoRatio::Landscape;
    }

    protected function tall(): bool
    {
        return $this->ratio === PromoRatio::Portrait;
    }

    /** The template's uploaded background picture over the whole design, when it has one. */
    protected function artwork(): void
    {
        if ($this->content->artwork !== null) {
            $this->c->photo($this->content->artwork, CardCanvas::shape('rect', 0, 0, $this->w, $this->h), 0, 0, $this->w, $this->h);
        }
    }

    protected function hasPhoto(int $index = 0): bool
    {
        return isset($this->content->photos[$index]);
    }

    /** Photo number $index cropped into a CardCanvas::shape(), or a quiet panel with the initial when there is none. */
    protected function photo(int $index, float $x, float $y, float $w, float $h, string $shape = 'rect', float $radius = 28): void
    {
        $points = CardCanvas::shape($shape, $x, $y, $w, $h, $radius);
        if ($this->hasPhoto($index)) {
            $this->c->photo($this->content->photos[$index], $points, $x, $y, $w, $h);

            return;
        }
        $this->c->polygon($points, $this->look->soft);
        $size = min($w, $h) * 0.4;
        $ink = PromoLook::readable($this->look->accent, $this->look->soft, PromoLook::on($this->look->soft));
        $this->c->text(mb_strtoupper(mb_substr($this->content->name, 0, 1)), $x + $w / 2, $y + $h / 2 - $size * 0.55, $size, CardFont::Serif, $ink, align: 'center');
    }

    /**
     * Text fitted into a width and a number of lines, shrinking from $max to $min. Returns the y below it;
     * without text nothing is drawn and $y comes back unchanged.
     */
    protected function block(?string $text, float $x, float $y, float $width, int $lines, float $max, float $min, CardFont $font, string $color, string $align = 'left', float $leading = 1.2): float
    {
        if ($text === null) {
            return $y;
        }
        $fit = $this->c->fit($text, $width, $lines, $max, $min, $font);
        foreach ($fit['lines'] as $line) {
            $this->c->text($line, $x, $y, $fit['size'], $font, $color, align: $align);
            $y += $fit['size'] * $leading;
        }

        return $y;
    }

    /** Height block() would use, for centring and stacking. */
    protected function blockHeight(?string $text, float $width, int $lines, float $max, float $min, CardFont $font, float $leading = 1.2): float
    {
        if ($text === null) {
            return 0;
        }
        $fit = $this->c->fit($text, $width, $lines, $max, $min, $font);

        return count($fit['lines']) * $fit['size'] * $leading;
    }

    /**
     * A price with its old price in brackets: "(was ₱10,000)" is set smaller, beside it or on a line of its own, and is
     * never split. Null when the price has no such note or does not fit whole.
     *
     * @return array{parts: list<array{string, float, float, float}>, width: float, height: float} text, x, y and size of each part
     */
    protected function notedPrice(string $price, float $width, int $lines, float $max, float $min): ?array
    {
        if (preg_match('/^(.+?)\s+(\([^()]+\))$/u', $price, $match) !== 1) {
            return null;
        }
        [, $main, $note] = $match;
        $measure = fn (string $text, float $size) => $this->c->measure($text, $size, CardFont::SansBold);
        $small = fn (float $size) => max($this->wide() ? 17 : 19, $size * 0.64);
        for ($size = $max; $size >= $min; $size -= 2) {
            $used = $measure($main, $size) + $size * 0.28;
            if ($used + $measure($note, $small($size)) <= $width) {
                // 0.8: both sit on one baseline.
                return ['parts' => [[$main, 0, 0, $size], [$note, $used, ($size - $small($size)) * 0.8, $small($size)]],
                    'width' => $used + $measure($note, $small($size)), 'height' => $size * 1.12];
            }
            if ($lines > 1 && $size < $max * 0.8) {
                break;
            }
        }
        for ($size = $lines > 1 ? $max : 0; $size >= $min; $size -= 2) {
            $wide = max($measure($main, $size), $measure($note, $small($size)));
            if ($wide <= $width) {
                return ['parts' => [[$main, 0, 0, $size], [$note, 0, $size * 1.14, $small($size)]], 'width' => $wide, 'height' => $size * 1.14 + $small($size) * 1.12];
            }
        }

        return null;
    }

    /** @param array{parts: list<array{string, float, float, float}>, width: float, height: float} $price */
    protected function drawPrice(array $price, float $x, float $y, string $color, string $align): void
    {
        $share = ['left' => 0, 'center' => 0.5, 'right' => 1][$align];
        $stacked = $price['parts'][1][1] === 0;
        foreach ($price['parts'] as [$text, $dx, $dy, $size]) {
            $wide = $stacked ? $this->c->measure($text, $size, CardFont::SansBold) : $price['width'];
            $this->c->text($text, $x - $wide * $share + $dx, $y + $dy, $size, CardFont::SansBold, $color);
        }
    }

    /** Supporting text shrinks more slowly than the headline when a design is full, so it stays easy to read. */
    protected static function ease(float $scale): float
    {
        return $scale ** 0.65;
    }

    /** How far to move large type set from the left, so a swash reaching past its start stays inside the margin. */
    protected function nudge(string $line, float $size, CardFont $font, string $align): float
    {
        return $align === 'left' && $size >= 40 ? max(0, -$this->c->bearing($line, $size, $font)) : 0;
    }

    /** Letter-spaced capitals on one line, shrinking to fit. Returns the y below it. */
    protected function label(?string $text, float $x, float $y, float $width, float $size, string $color, string $align = 'left', float $tracking = 2, CardFont $font = CardFont::SansBold): float
    {
        if ($text === null) {
            return $y;
        }
        $text = mb_strtoupper($text);
        while ($size > 14 && $this->c->measure($text, $size, $font, $tracking) > $width) {
            $size--;
            $tracking = max(0, $tracking - 0.15);
        }
        if ($this->c->measure($text, $size, $font, $tracking) > $width) {
            [$text, $tracking] = [$this->c->fit($text, $width, 1, $size, $size, $font)['lines'][0], 0];
        }
        $this->c->text($text, $x, $y, $size, $font, $color, $tracking, $align);

        return $y + $size * 1.3;
    }

    /** Round logo with a ring. Draws nothing without a logo and returns whether it drew. */
    protected function logo(float $x, float $y, float $size, string $ring): bool
    {
        if ($this->content->logo === null || $size <= 0) {
            return false;
        }
        $this->c->circle($x + $size / 2, $y + $size / 2, $size / 2 + 2, $ring);
        $this->c->photo($this->content->logo, CardCanvas::shape('circle', $x, $y, $size, $size), $x, $y, $size, $size);

        return true;
    }

    /** QR code to the public profile. Draws nothing without an address and returns its size (0 then). */
    protected function qr(float $x, float $y, string $dark = '#20231D', string $light = '#FFFFFF'): float
    {
        if ($this->content->url === null) {
            return 0;
        }
        $size = $this->c->qrSize($this->content->url);
        $this->c->qr($this->content->url, $x, $y, $size, $dark, $light);

        return $size;
    }

    /** Small "foreventsPh" credit with the exact brand casing. */
    protected function credit(float $x, float $y, float $size, string $color, string $align = 'left'): void
    {
        $this->c->text('foreventsPh', $x, $y, $size, CardFont::SansSemibold, $color, align: $align);
    }

    /** Most display fonts have no peso sign and Italiana has no dashes; such a text gets a face that has them. */
    protected static function readableFace(CardFont $font, string $text): CardFont
    {
        return match (true) {
            str_contains($text, '₱') && ! in_array($font, [CardFont::Sans, CardFont::SansSemibold, CardFont::SansBold], true) => CardFont::SansBold,
            $font === CardFont::Fine && preg_match('/[–—]/u', $text) === 1 => CardFont::Roman,
            default => $font,
        };
    }
}
