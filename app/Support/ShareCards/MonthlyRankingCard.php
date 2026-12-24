<?php

namespace App\Support\ShareCards;

use GdImage;

/**
 * "Best of the month" picture with the share card canvas: the title and the top four photos with their rank
 * and supplier. 'wide' is 1200 × 630 for link previews, 'square' 1080 × 1080 for feed posts.
 */
final class MonthlyRankingCard
{
    /** Raise when the design changes, so cached pictures are drawn again. */
    public const VERSION = 2;

    private const INK = '#20231D';

    private const MUTED = '#5B6057';

    private const TEAL = '#0F766E';

    private CardCanvas $canvas;

    /** @param list<array{rank: int, name: string, photo: ?GdImage}> $places */
    public function render(string $title, array $places, string $size): string
    {
        $square = $size === 'square';
        $this->canvas = new CardCanvas('#FFFFFF', $square ? 1080 : CardCanvas::WIDTH, $square ? 1080 : CardCanvas::HEIGHT);
        $note = ['Ranked by appreciations from', 'foreventsPh members. Never paid for.'];

        if ($square) {
            $this->wordmark(60, 56, 28);
            $fit = $this->canvas->fit($title, 960, 1, 72, 40, CardFont::Serif);
            $this->canvas->text($fit['lines'][0], 60, 112, $fit['size'], CardFont::Serif, self::INK);
            $this->canvas->text(implode(' ', $note), 60, 206, 24, CardFont::Sans, self::MUTED);
            $this->grid($places, 60, 270, 960, 750);
        } else {
            $this->wordmark(56, 56, 26);
            $this->canvas->text('Best of', 56, 140, 64, CardFont::Serif, self::INK);
            $month = trim(substr($title, strlen('Best of')));
            $fit = $this->canvas->fit($month, 330, 1, 56, 30, CardFont::Serif);
            $this->canvas->text($fit['lines'][0], 56, 214, $fit['size'], CardFont::Serif, self::TEAL);
            $this->canvas->rect(56, 300, 64, 4, self::TEAL);
            foreach ($note as $i => $line) {
                $this->canvas->text($line, 56, 330 + $i * 30, 21, CardFont::Sans, self::MUTED);
            }
            $this->grid($places, 440, 40, 720, 550);
        }

        return $this->canvas->encode('png');
    }

    /** @param list<array{rank: int, name: string, photo: ?GdImage}> $places */
    private function grid(array $places, float $x, float $y, float $w, float $h): void
    {
        $count = count($places);
        $columns = $count >= 2 ? 2 : 1;
        $rows = $count > 2 ? 2 : 1;
        $gap = 16;
        $cw = ($w - $gap * ($columns - 1)) / $columns;
        $ch = ($h - $gap * ($rows - 1)) / $rows;
        foreach (array_values($places) as $i => $place) {
            $cx = $x + ($i % $columns) * ($cw + $gap);
            $cy = $y + intdiv($i, $columns) * ($ch + $gap);
            $place['photo'] !== null
                ? $this->canvas->photo($place['photo'], CardCanvas::shape('rect', $cx, $cy, $cw, $ch), $cx, $cy, $cw, $ch)
                : $this->canvas->polygon(CardCanvas::shape('rect', $cx, $cy, $cw, $ch), '#E9EBE6');
            // Dark fade under the name so it reads on any photo.
            $this->canvas->gradient($cx, $cy + $ch - 96, $cw, 96, '#0B0C0E', '#0B0C0E', fromOpacity: 0, toOpacity: 0.72);
            $name = $this->canvas->fit(CardCanvas::clean($place['name']) ?? 'Event supplier', $cw - 40, 1, 26, 16, CardFont::SansSemibold);
            $this->canvas->text($name['lines'][0], $cx + 20, $cy + $ch - 20 - $name['size'], $name['size'], CardFont::SansSemibold, '#FFFFFF');
            $this->canvas->circle($cx + 40, $cy + 40, 26, self::TEAL);
            $this->canvas->text((string) $place['rank'], $cx + 40, $cy + 25, 28, CardFont::SansBold, '#FFFFFF', align: 'center');
        }
    }

    private function wordmark(float $x, float $y, float $size): void
    {
        $this->canvas->text('forevents', $x, $y, $size, CardFont::SansSemibold, self::INK);
        $this->canvas->text('Ph', $x + $this->canvas->measure('forevents', $size, CardFont::SansSemibold) + 1, $y, $size, CardFont::SansSemibold, '#115E59');
    }
}
