<?php

namespace App\Services\Promo;

use GdImage;

/**
 * Placeholder photos for the library pictures, in resources/promo-samples. They were generated in Canva for this
 * purpose and show no real event, person or supplier. They appear only beside "Your business name".
 */
final class SamplePhoto
{
    public static function open(string $name): GdImage
    {
        return imagecreatefromjpeg(resource_path("promo-samples/{$name}.jpg")) ?: throw new \RuntimeException("The placeholder photo {$name} is missing.");
    }

    /**
     * The abstract stand-in of Content Studio samples: blurred lights in the layout's own colours.
     *
     * @param  array<string, string>  $look
     */
    public static function make(array $look, int $index): GdImage
    {
        // Drawn small and enlarged at the end, which blurs it for almost nothing.
        [$w, $h] = $index % 2 === 0 ? [120, 150] : [150, 120];
        $rgb = fn (string $hex) => array_map(hexdec(...), str_split(ltrim($hex, '#'), 2));
        [$from, $to] = [$rgb($look['accent']), $rgb($index % 2 === 0 ? '#2B2A33' : $look['soft'])];
        $image = imagecreatetruecolor($w, $h);
        imagealphablending($image, true);
        for ($y = 0; $y < $h; $y++) {
            $t = 0.25 + 0.65 * $y / $h;
            imageline($image, 0, $y, $w, $y, imagecolorallocate($image, ...array_map(fn (int $a, int $b) => (int) round($a + ($b - $a) * $t), $from, $to)));
        }
        // The same lights every time, so a sample never changes between two requests.
        for ($i = 0; $i < 16; $i++) {
            $seed = crc32("{$index}-{$i}");
            $size = 8 + $seed % 30;
            imagefilledellipse($image, ($seed >> 4) % $w, ($seed >> 9) % $h, $size, $size, imagecolorallocatealpha($image, 255, 240, 214, 96 + $seed % 24));
        }
        for ($i = 0; $i < 3; $i++) {
            imagefilter($image, IMG_FILTER_GAUSSIAN_BLUR);
        }

        return imagescale($image, $w * 5, $h * 5, IMG_BICUBIC) ?: $image;
    }
}
