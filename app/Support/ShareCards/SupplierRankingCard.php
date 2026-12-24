<?php

namespace App\Support\ShareCards;

use GdImage;

/**
 * Ranking achievement picture (owner request 2026-12-24): the business, its rank and list, the dated period, the
 * wordmark and the profile address. 'wide' 1200 × 630 for link previews, 'square' 1080 × 1080 for feed posts.
 */
final class SupplierRankingCard
{
    /** Raise when the design changes, so cached pictures are drawn again. */
    public const VERSION = 2;

    private const INK = '#20231D';

    private const MUTED = '#5B6057';

    private const TEAL = '#0F766E';

    private CardCanvas $canvas;

    public function render(string $name, ?GdImage $logo, int $rank, string $title, string $period, string $url, string $size): string
    {
        $square = $size === 'square';
        [$w, $h] = $square ? [1080, 1080] : [CardCanvas::WIDTH, CardCanvas::HEIGHT];
        $this->canvas = new CardCanvas('#FFFFFF', $w, $h);
        $m = $square ? 72 : 64;
        $inner = $w - 2 * $m;

        $this->wordmark($m, $m - 8, $square ? 34 : 30);
        $this->canvas->rect(0, 0, $w, 12, self::TEAL);

        // Logo (or initial) and the business name.
        $logoSize = $square ? 128 : 96;
        $y = $square ? 190 : 130;
        $logo !== null
            ? $this->canvas->photo($logo, CardCanvas::shape('circle', $m, $y, $logoSize, $logoSize), $m, $y, $logoSize, $logoSize)
            : $this->canvas->circle($m + $logoSize / 2, $y + $logoSize / 2, $logoSize / 2, self::INK);
        if ($logo === null) {
            $initial = mb_strtoupper(mb_substr(CardCanvas::clean($name) ?? 'F', 0, 1));
            $this->canvas->text($initial, $m + $logoSize / 2, $y + $logoSize * 0.2, $logoSize * 0.5, CardFont::SansBold, '#FFFFFF', align: 'center');
        }
        $nameFit = $this->canvas->fit(CardCanvas::clean($name) ?? 'Event supplier', $inner - $logoSize - 28, 1, $square ? 48 : 42, 24, CardFont::SansSemibold);
        $this->canvas->text($nameFit['lines'][0], $m + $logoSize + 28, $y + ($logoSize - $nameFit['size']) / 2, $nameFit['size'], CardFont::SansSemibold, self::INK);

        // The rank and the list it is in.
        $y += $logoSize + ($square ? 80 : 36);
        $rankSize = $square ? 200 : 112;
        $this->canvas->text("#{$rank}", $m - 4, $y, $rankSize, CardFont::Serif, self::TEAL);
        $y += $rankSize * 1.02;
        $titleFit = $this->canvas->fit($title, $inner, 2, $square ? 52 : 40, 24, CardFont::Serif);
        foreach ($titleFit['lines'] as $i => $line) {
            $this->canvas->text($line, $m, $y + $i * $titleFit['size'] * 1.15, $titleFit['size'], CardFont::Serif, self::INK);
        }

        // Footer: period, the never-paid note and the profile address.
        $foot = $h - $m - ($square ? 96 : 70);
        if ($square) {
            $this->canvas->rect($m, $foot - 20, 64, 4, self::TEAL);
        }
        $this->canvas->text($period.' · Never paid for', $m, $foot, $square ? 28 : 24, CardFont::Sans, self::MUTED);
        $address = $this->canvas->fit($url, $inner, 1, $square ? 28 : 24, 14, CardFont::SansSemibold);
        $this->canvas->text($address['lines'][0], $m, $foot + ($square ? 44 : 36), $address['size'], CardFont::SansSemibold, self::INK);

        return $this->canvas->encode('png');
    }

    private function wordmark(float $x, float $y, float $size): void
    {
        $this->canvas->text('forevents', $x, $y, $size, CardFont::SansSemibold, self::INK);
        $this->canvas->text('Ph', $x + $this->canvas->measure('forevents', $size, CardFont::SansSemibold) + 1, $y, $size, CardFont::SansSemibold, '#115E59');
    }
}
