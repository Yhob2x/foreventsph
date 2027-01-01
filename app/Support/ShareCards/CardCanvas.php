<?php

namespace App\Support\ShareCards;

use BaconQrCode\Common\ErrorCorrectionLevel;
use BaconQrCode\Encoder\ByteMatrix;
use BaconQrCode\Encoder\Encoder;
use GdImage;
use Normalizer;

/**
 * Small drawing layer over GD for share cards and promo designs. Callers use the coordinates of the final
 * picture (1200 × 630 unless given); everything is drawn at twice that size and scaled down once, which
 * smooths shapes and text.
 */
final class CardCanvas
{
    public const WIDTH = 1200;

    public const HEIGHT = 630;

    /** Share of the font size between the top of a line and its baseline. */
    private const BASELINE = 0.82;

    /** The two leaves of public/logo-mark.svg, 100 wide: a start, then lines (2 numbers), quadratic (4) and cubic (6) curves. */
    private const MARK = [
        [[0.5, 40.8], [0.5, 17.1, 19.7, 0, 51.2, 0], [98.6, 0], [100, 0, 100, 1.4], [99, 16.5, 86.7, 26.9, 70.3, 26.9], [46.4, 26.9], [25.7, 26.9, 11.7, 36, 3.3, 52], [2.9, 53.2, 1.6, 53.2], [0.5, 53.2, 0.5, 51.8]],
        [[0, 78.3], [0, 57.6, 20.3, 40, 46.4, 40], [78.3, 40], [79.5, 40, 79.5, 41.5], [79.5, 56.8, 69.5, 67.1, 55.2, 67.1], [40, 67.1], [29.7, 67.1, 21.7, 70.7, 14.5, 77.5], [3.3, 88.3], [2.4, 89.3, 1.4, 89.3], [0, 89.3, 0, 87.9]],
    ];

    private GdImage $image;

    /** @var array<string, float> */
    private array $widths = [];

    /** @param int $scale drawn at this multiple; 1 is quicker and enough for a picture that is scaled down anyway */
    public function __construct(string $background, public readonly int $width = self::WIDTH, public readonly int $height = self::HEIGHT, private readonly int $scale = 2)
    {
        $this->image = imagecreatetruecolor($width * $scale, $height * $scale);
        imagealphablending($this->image, true);
        $this->rect(0, 0, $width, $height, $background);
    }

    /** @param int|null $outputWidth width of the encoded picture; the drawing's own width without it */
    public function encode(string $format, ?int $outputWidth = null): string
    {
        $width = $outputWidth ?? $this->width;
        $height = (int) round($this->height * $width / $this->width);
        $final = imagecreatetruecolor($width, $height);
        imagecopyresampled($final, $this->image, 0, 0, 0, 0, $width, $height, imagesx($this->image), imagesy($this->image));
        ob_start();
        try {
            $format === 'png' ? imagepng($final, null, 7) : imagejpeg($final, null, 88);
        } finally {
            $bytes = (string) ob_get_clean();
        }
        if ($bytes === '') {
            throw new \RuntimeException('The share card could not be encoded.');
        }

        return $bytes;
    }

    /** @param float $opacity 0 (invisible) to 1 */
    public function rect(float $x, float $y, float $w, float $h, string $color, float $opacity = 1): void
    {
        imagefilledrectangle($this->image, $this->px($x), $this->px($y), $this->px($x + $w) - 1, $this->px($y + $h) - 1, $this->color($color, $opacity));
    }

    /** @param list<array{float, float}> $points */
    public function polygon(array $points, string $color, float $opacity = 1): void
    {
        imagefilledpolygon($this->image, $this->flatten($points), $this->color($color, $opacity));
    }

    /** Draws only inside a box until called without one. */
    public function clip(?float $x = null, float $y = 0, float $w = 0, float $h = 0): void
    {
        $x === null ? imagesetclip($this->image, 0, 0, imagesx($this->image) - 1, imagesy($this->image) - 1)
            : imagesetclip($this->image, $this->px($x), $this->px($y), $this->px($x + $w) - 1, $this->px($y + $h) - 1);
    }

    public function circle(float $cx, float $cy, float $radius, string $color, float $opacity = 1): void
    {
        $this->polygon(self::arc($cx, $cy, $radius, 0, 360), $color, $opacity);
    }

    public function frame(float $x, float $y, float $w, float $h, float $line, string $color): void
    {
        $this->rect($x, $y, $w, $line, $color);
        $this->rect($x, $y + $h - $line, $w, $line, $color);
        $this->rect($x, $y, $line, $h, $color);
        $this->rect($x + $w - $line, $y, $line, $h, $color);
    }

    public function gradient(float $x, float $y, float $w, float $h, string $from, string $to, bool $across = false, float $fromOpacity = 1, float $toOpacity = 1): void
    {
        [$a, $b] = [self::rgb($from), self::rgb($to)];
        $steps = $this->px($across ? $w : $h);
        for ($i = 0; $i < $steps; $i++) {
            $t = $i / max(1, $steps - 1);
            $color = imagecolorallocatealpha($this->image,
                (int) round($a[0] + ($b[0] - $a[0]) * $t), (int) round($a[1] + ($b[1] - $a[1]) * $t), (int) round($a[2] + ($b[2] - $a[2]) * $t),
                self::alpha($fromOpacity + ($toOpacity - $fromOpacity) * $t));
            $across
                ? imagefilledrectangle($this->image, $this->px($x) + $i, $this->px($y), $this->px($x) + $i, $this->px($y + $h) - 1, $color)
                : imagefilledrectangle($this->image, $this->px($x), $this->px($y) + $i, $this->px($x + $w) - 1, $this->px($y) + $i, $color);
        }
    }

    /**
     * Fills a shape with a photo, cropped to cover the shape's box. Tall photos keep more of their upper part,
     * where faces and centrepieces usually are.
     *
     * @param  list<array{float, float}>  $shape
     * @param  array{float, float}  $focus  which part stays when cropped: 0 is the left or top edge, 1 the right or bottom
     * @param  float  $zoom  1 shows as much of the photo as fits
     */
    public function photo(GdImage $photo, array $shape, float $x, float $y, float $w, float $h, array $focus = [0.5, 0.38], float $zoom = 1): void
    {
        [$sw, $sh] = [imagesx($photo), imagesy($photo)];
        $scale = max($w / $sw, $h / $sh) * $zoom;
        [$cw, $ch] = [$w / $scale, $h / $scale];
        // One pixel larger than the shape: a polygon includes its far edge, which would show white.
        $tile = imagecreatetruecolor(imagesx($this->image), imagesy($this->image));
        // White behind it, so a transparent logo does not turn black.
        imagefilledrectangle($tile, 0, 0, imagesx($tile), imagesy($tile), imagecolorallocate($tile, 255, 255, 255));
        imagecopyresampled($tile, $photo, $this->px($x), $this->px($y), (int) round(($sw - $cw) * $focus[0]), (int) round(($sh - $ch) * $focus[1]),
            $this->px($w) + 1, $this->px($h) + 1, (int) round($cw), (int) round($ch));
        imagesettile($this->image, $tile);
        imagefilledpolygon($this->image, $this->flatten($shape), IMG_COLOR_TILED);
    }

    /**
     * A photo turned counterclockwise around the centre of its box, cropped like photo().
     *
     * @param  array{float, float}  $focus
     */
    public function turnedPhoto(GdImage $photo, float $x, float $y, float $w, float $h, float $degrees, array $focus = [0.5, 0.38], float $zoom = 1): void
    {
        [$sw, $sh] = [imagesx($photo), imagesy($photo)];
        $scale = max($w / $sw, $h / $sh) * $zoom;
        [$cw, $ch] = [$w / $scale, $h / $scale];
        // A little larger than the box, so no background shows along the turned edge.
        [$pw, $ph] = [$this->px($w) + 6, $this->px($h) + 6];
        $crop = imagecreatetruecolor($pw, $ph);
        imagecopyresampled($crop, $photo, 0, 0, (int) round(($sw - $cw) * $focus[0]), (int) round(($sh - $ch) * $focus[1]), $pw, $ph, (int) round($cw), (int) round($ch));
        $turned = imagerotate($crop, $degrees, 0) ?: $crop;
        $tile = imagecreatetruecolor(imagesx($this->image), imagesy($this->image));
        imagecopy($tile, $turned, $this->px($x + $w / 2) - intdiv(imagesx($turned), 2), $this->px($y + $h / 2) - intdiv(imagesy($turned), 2), 0, 0, imagesx($turned), imagesy($turned));
        imagesettile($this->image, $tile);
        imagefilledpolygon($this->image, $this->flatten(self::turnedBox($x, $y, $w, $h, $degrees)), IMG_COLOR_TILED);
    }

    /** The corners of a box turned counterclockwise around its centre. @return list<array{float, float}> */
    public static function turnedBox(float $x, float $y, float $w, float $h, float $degrees): array
    {
        [$sin, $cos] = [sin(deg2rad($degrees)), cos(deg2rad($degrees))];

        return array_map(fn (array $p) => [$x + $w / 2 + $p[0] * $cos + $p[1] * $sin, $y + $h / 2 - $p[0] * $sin + $p[1] * $cos],
            [[-$w / 2, -$h / 2], [$w / 2, -$h / 2], [$w / 2, $h / 2], [-$w / 2, $h / 2]]);
    }

    /** One line of text turned counterclockwise; `$x`, `$y` is where its baseline starts (or its middle, or its end). */
    public function turnedText(string $text, float $x, float $y, float $size, CardFont $font, string $color, float $degrees, float $tracking = 0, string $align = 'left'): void
    {
        [$sin, $cos] = [sin(deg2rad($degrees)), cos(deg2rad($degrees))];
        $back = $this->measure($text, $size, $font, $tracking) * ['left' => 0, 'center' => 0.5, 'right' => 1][$align];
        [$x, $y] = [$x - $back * $cos, $y + $back * $sin];
        foreach ($tracking === 0.0 ? [$text] : mb_str_split($text) as $part) {
            imagettftext($this->image, $this->points($size), $degrees, $this->px($x), $this->px($y), $this->color($color), $font->path(), $part);
            $step = $tracking === 0.0 ? 0 : $this->advance($part, $size, $font) + $tracking;
            [$x, $y] = [$x + $step * $cos, $y - $step * $sin];
        }
    }

    public function line(float $x1, float $y1, float $x2, float $y2, float $width, string $color, float $opacity = 1): void
    {
        $length = max(0.01, hypot($x2 - $x1, $y2 - $y1));
        [$dx, $dy] = [($y2 - $y1) / $length * $width / 2, ($x2 - $x1) / $length * $width / 2];
        $this->polygon([[$x1 + $dx, $y1 - $dy], [$x2 + $dx, $y2 - $dy], [$x2 - $dx, $y2 + $dy], [$x1 - $dx, $y1 + $dy]], $color, $opacity);
    }

    /** Black and white with a little more contrast, as a new picture. */
    public static function mono(GdImage $photo): GdImage
    {
        $copy = imagescale($photo, imagesx($photo), imagesy($photo)) ?: $photo;
        imagefilter($copy, IMG_FILTER_GRAYSCALE);
        imagefilter($copy, IMG_FILTER_CONTRAST, -8);

        return $copy;
    }

    /** One line of text; `$y` is the top of the line. */
    public function text(string $text, float $x, float $y, float $size, CardFont $font, string $color, float $tracking = 0, string $align = 'left'): void
    {
        if ($align !== 'left') {
            $x -= $this->measure($text, $size, $font, $tracking) / ($align === 'center' ? 2 : 1);
        }
        $baseline = $this->px($y + $size * self::BASELINE);
        $ink = $this->color($color);
        if ($tracking === 0.0) {
            imagettftext($this->image, $this->points($size), 0, $this->px($x), $baseline, $ink, $font->path(), $text);

            return;
        }
        foreach (mb_str_split($text) as $character) {
            imagettftext($this->image, $this->points($size), 0, $this->px($x), $baseline, $ink, $font->path(), $character);
            $x += $this->advance($character, $size, $font) + $tracking;
        }
    }

    /**
     * The logo: the F mark and the name in the exact brand casing. `$y` is the top of the line. The mark has the
     * brand's teals; with another accent, as on dark cards, it takes that colour.
     */
    public function wordmark(float $x, float $y, float $size, string $ink = '#20231D', ?string $accent = null, string $align = 'left'): void
    {
        $font = CardFont::SansSemibold;
        $nameAt = $size * 1.42;
        $first = $nameAt + $this->measure('forevents', $size, $font);
        $x -= match ($align) {
            'right' => $this->wordmarkWidth($size), 'center' => $this->wordmarkWidth($size) / 2, default => 0
        };
        foreach (self::MARK as $i => $leaf) {
            // The gradient of the mark, as one colour per leaf.
            $this->polygon(self::outline($leaf, $x, $y, $size / 89.3), $accent ?? ['#00A396', '#008A81'][$i]);
        }
        $this->text('forevents', $x + $nameAt, $y, $size, $font, $ink);
        $this->text('Ph', $x + $first + 1, $y, $size, $font, $accent ?? '#115E59');
    }

    public function wordmarkWidth(float $size): float
    {
        return $size * 1.42 + $this->measure('forevents', $size, CardFont::SansSemibold) + $this->measure('Ph', $size, CardFont::SansSemibold);
    }

    /**
     * @param  list<list<float|int>>  $path
     * @return list<array{float, float}>
     */
    private static function outline(array $path, float $x, float $y, float $scale): array
    {
        $points = [];
        $from = [0, 0];
        foreach ($path as $step) {
            $curve = [$from, ...array_chunk($step, 2)];
            $from = end($curve);
            for ($i = 1, $parts = count($step) === 2 ? 1 : 12; $i <= $parts; $i++) {
                $at = $curve;
                // De Casteljau: a point on each line between the points, until one is left.
                while (count($at) > 1) {
                    $at = array_map(fn (array $a, array $b) => [$a[0] + ($b[0] - $a[0]) * $i / $parts, $a[1] + ($b[1] - $a[1]) * $i / $parts], array_slice($at, 0, -1), array_slice($at, 1));
                }
                $points[] = [$x + $at[0][0] * $scale, $y + $at[0][1] * $scale];
            }
        }

        return $points;
    }

    public function measure(string $text, float $size, CardFont $font, float $tracking = 0): float
    {
        if ($text === '') {
            return 0;
        }
        if ($tracking === 0.0) {
            return $this->width($text, $size, $font);
        }

        return array_sum(array_map(fn (string $character) => $this->advance($character, $size, $font) + $tracking, mb_str_split($text))) - $tracking;
    }

    /** Where the ink of a line begins, seen from its start; negative when a swash reaches to the left of it. */
    public function bearing(string $text, float $size, CardFont $font): float
    {
        $box = imagettfbbox($this->points($size), 0, $font->path(), $text);

        return $box === false ? 0 : $box[0] / $this->scale;
    }

    /**
     * The largest size at which the text fits the width in `$maxLines`; at the smallest size it ends with "…".
     *
     * @return array{lines: list<string>, size: float}
     */
    public function fit(string $text, float $width, int $maxLines, float $maxSize, float $minSize, CardFont $font): array
    {
        for ($size = $maxSize; ; $size = max($minSize, $size - 2)) {
            $words = explode(' ', $text);
            $fits = collect($words)->every(fn (string $word) => $this->width($word, $size, $font) <= $width);
            $lines = $this->wrap($words, $width, $size, $font);
            if ($fits && count($lines) <= $maxLines) {
                return ['lines' => $lines, 'size' => $size];
            }
            if ($size <= $minSize) {
                break;
            }
        }
        $cut = count($lines) > $maxLines;
        $lines = array_slice($lines, 0, $maxLines);
        foreach ($lines as $i => $line) {
            $shorten = $cut && $i === $maxLines - 1;
            while (mb_strlen($line) > 1 && ($shorten || $this->width($line, $size, $font) > $width)) {
                $line = rtrim(mb_substr(rtrim($line, '…'), 0, -1), ' ,.;:-').'…';
                $shorten = false;
            }
            $lines[$i] = $line;
        }

        return ['lines' => $lines, 'size' => $size];
    }

    /** The whole text at one size over as many lines as it needs; a word wider than the line is split. @return list<string> */
    public function lines(string $text, float $width, float $size, CardFont $font): array
    {
        $words = [];
        foreach (explode(' ', $text) as $word) {
            while (mb_strlen($word) > 1 && $this->width($word, $size, $font) > $width) {
                // The longest start that fits, found by halving: measuring is slow.
                [$length, $tooLong] = [1, mb_strlen($word)];
                while ($tooLong - $length > 1) {
                    $middle = intdiv($length + $tooLong, 2);
                    $this->width(mb_substr($word, 0, $middle), $size, $font) > $width ? $tooLong = $middle : $length = $middle;
                }
                $words[] = mb_substr($word, 0, $length);
                $word = mb_substr($word, $length);
            }
            $words[] = $word;
        }

        return $this->wrap($words, $width, $size, $font);
    }

    /** The text in slanted rows over the whole picture, light with a dark edge so it shows on any background. */
    public function watermark(string $text): void
    {
        $font = CardFont::SansBold;
        $size = $this->width / 22;
        $step = $this->measure($text, $size, $font) + $size * 2;
        for ($row = 0, $y = $size; $y < $this->height * 1.4; $row++, $y += $size * 3.6) {
            for ($x = $row % 2 === 0 ? -$step / 2 : -$step; $x < $this->width; $x += $step) {
                imagettftext($this->image, $this->points($size), 20, $this->px($x) + $this->scale, $this->px($y) + $this->scale, $this->color('#000000', 0.35), $font->path(), $text);
                imagettftext($this->image, $this->points($size), 20, $this->px($x), $this->px($y), $this->color('#FFFFFF', 0.5), $font->path(), $text);
            }
        }
    }

    /** Three pixels per module (or more), so phones can read it from a screen; long addresses give a bigger square. */
    public function qrSize(string $content, int $module = 3): int
    {
        return min(45 * $module, $module * ($this->qrMatrix($content)->getWidth() + 4));
    }

    /** QR code on its own light square, which scanners need as a quiet zone. */
    public function qr(string $content, float $x, float $y, float $size, string $dark = '#20231D', string $light = '#FFFFFF'): void
    {
        $matrix = $this->qrMatrix($content);
        $count = $matrix->getWidth();
        $this->rect($x, $y, $size, $size, $light);
        // Whole pixels per module keep the code sharp after scaling down.
        $module = max(1, (int) floor($size / ($count + 4)));
        $offset = (int) floor(($size - $module * $count) / 2);
        for ($row = 0; $row < $count; $row++) {
            for ($column = 0; $column < $count; $column++) {
                if ($matrix->get($column, $row) === 1) {
                    $this->rect(round($x) + $offset + $column * $module, round($y) + $offset + $row * $module, $module, $module, $dark);
                }
            }
        }
    }

    private function qrMatrix(string $content): ByteMatrix
    {
        return Encoder::encode($content, ErrorCorrectionLevel::L(), 'UTF-8', null, false)->getMatrix();
    }

    /** @return list<array{float, float}> */
    public static function shape(string $shape, float $x, float $y, float $w, float $h, float $radius = 28): array
    {
        return match ($shape) {
            'rounded' => [
                ...self::arc($x + $w - $radius, $y + $radius, $radius, 270, 360), ...self::arc($x + $w - $radius, $y + $h - $radius, $radius, 0, 90),
                ...self::arc($x + $radius, $y + $h - $radius, $radius, 90, 180), ...self::arc($x + $radius, $y + $radius, $radius, 180, 270),
            ],
            'arch' => (function () use ($x, $y, $w, $h): array {
                // A half ellipse, so a wide photo keeps most of its height.
                $rise = min($w / 2, $h * 0.42);
                $top = array_map(fn (int $d) => [$x + $w / 2 + cos(deg2rad($d)) * $w / 2, $y + $rise + sin(deg2rad($d)) * $rise], range(180, 360, 2));

                return [...$top, [$x + $w, $y + $h], [$x, $y + $h]];
            })(),
            'slant' => [[$x + min(90, $w * 0.16), $y], [$x + $w, $y], [$x + $w, $y + $h], [$x, $y + $h]],
            'circle' => self::arc($x + $w / 2, $y + $h / 2, $w / 2, 0, 360),
            'oval' => array_map(fn (int $d) => [$x + $w / 2 + cos(deg2rad($d)) * $w / 2, $y + $h / 2 + sin(deg2rad($d)) * $h / 2], range(0, 358, 2)),
            default => [[$x, $y], [$x + $w, $y], [$x + $w, $y + $h], [$x, $y + $h]],
        };
    }

    /** Text the card fonts can draw: styled letters become plain ones, emoji and control characters go. */
    public static function clean(?string $text): ?string
    {
        if ($text === null) {
            return null;
        }
        $text = Normalizer::normalize(mb_scrub($text), Normalizer::FORM_KC) ?: $text;
        $text = preg_replace('/[^\p{Latin}\p{N}\p{P}\p{Sc}\p{Sm}\p{Zs}\s™®©°]/u', '', $text) ?? '';
        $text = trim(preg_replace('/\s+/u', ' ', $text) ?? '');

        return $text === '' ? null : $text;
    }

    /** @return list<array{float, float}> */
    private static function arc(float $cx, float $cy, float $radius, int $from, int $to): array
    {
        return array_map(fn (int $degrees) => [$cx + cos(deg2rad($degrees)) * $radius, $cy + sin(deg2rad($degrees)) * $radius], range($from, $to, 3));
    }

    /**
     * @param  list<string>  $words
     * @return list<string>
     */
    private function wrap(array $words, float $width, float $size, CardFont $font): array
    {
        $lines = [''];
        foreach ($words as $word) {
            $last = array_key_last($lines);
            $longer = trim($lines[$last].' '.$word);
            if ($lines[$last] === '' || $this->width($longer, $size, $font) <= $width) {
                $lines[$last] = $longer;
            } else {
                $lines[] = $word;
            }
        }

        return $lines;
    }

    private function width(string $text, float $size, CardFont $font): float
    {
        // Fitting asks for the same widths many times, and measuring is the slow part.
        return $this->widths["{$font->value}|{$size}|{$text}"] ??= (function () use ($text, $size, $font): float {
            $box = imagettfbbox($this->points($size), 0, $font->path(), $text);

            return $box === false ? 0 : ($box[2] - min(0, $box[0])) / $this->scale;
        })();
    }

    /** Width of one character with its side spacing (a box alone would lose it, and spaces have none). */
    private function advance(string $character, float $size, CardFont $font): float
    {
        return $this->width('H'.$character.'H', $size, $font) - $this->width('HH', $size, $font);
    }

    private function points(float $size): float
    {
        return $size * $this->scale * 0.75;
    }

    private function px(float $value): int
    {
        return (int) round($value * $this->scale);
    }

    /**
     * @param  list<array{float, float}>  $points
     * @return list<int>
     */
    private function flatten(array $points): array
    {
        return array_merge(...array_map(fn (array $point) => [$this->px($point[0]), $this->px($point[1])], $points));
    }

    private function color(string $hex, float $opacity = 1): int
    {
        return imagecolorallocatealpha($this->image, ...[...self::rgb($hex), self::alpha($opacity)]);
    }

    private static function alpha(float $opacity): int
    {
        return (int) round(127 * (1 - max(0, min(1, $opacity))));
    }

    /** @return array{int, int, int} */
    private static function rgb(string $hex): array
    {
        return array_map(hexdec(...), str_split(ltrim($hex, '#'), 2));
    }
}
