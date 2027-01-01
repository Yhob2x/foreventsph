<?php

namespace App\Support\Promo;

use App\Enums\PromoPalette;
use App\Support\ShareCards\CardFont;

/** Colours and display type of a template. */
final readonly class PromoLook
{
    /** Colour keys, all `#RRGGBB`: background, text, secondary text, highlight, second surface. */
    public const COLORS = ['paper', 'ink', 'muted', 'accent', 'soft'];

    public function __construct(
        public string $paper,
        public string $ink,
        public string $muted,
        public string $accent,
        public string $soft,
        public CardFont $font,
    ) {}

    /** The template's look, in another palette or with another highlight when the supplier chose one. @param array<string, string> $look */
    public static function from(array $look, ?string $accent = null, ?PromoPalette $palette = null): self
    {
        $look = [...$look, ...$palette?->colors() ?? []];

        return new self($look['paper'], $look['ink'], $look['muted'], $accent ?? $look['accent'], $look['soft'], CardFont::from($look['font']));
    }

    /** Black or white, whichever reads better on the colour. */
    public static function on(string $color): string
    {
        return self::contrast($color, '#FFFFFF') >= self::contrast($color, '#16181A') ? '#FFFFFF' : '#16181A';
    }

    /** The colour when it is readable (3:1, large text) on the background, else the fallback. */
    public static function readable(string $color, string $background, string $fallback): string
    {
        return self::contrast($color, $background) >= 3 ? $color : $fallback;
    }

    public static function contrast(string $a, string $b): float
    {
        [$x, $y] = [self::luminance($a), self::luminance($b)];

        return (max($x, $y) + 0.05) / (min($x, $y) + 0.05);
    }

    private static function luminance(string $hex): float
    {
        [$r, $g, $b] = array_map(function (string $part): float {
            $value = hexdec($part) / 255;

            return $value <= 0.03928 ? $value / 12.92 : (($value + 0.055) / 1.055) ** 2.4;
        }, str_split(ltrim($hex, '#'), 2));

        return 0.2126 * $r + 0.7152 * $g + 0.0722 * $b;
    }
}
