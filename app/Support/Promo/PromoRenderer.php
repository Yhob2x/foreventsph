<?php

namespace App\Support\Promo;

use App\Enums\PromoComposition;
use App\Enums\PromoRatio;
use App\Support\ShareCards\CardCanvas;

/** Draws a promo design with GD, on the server only: the browser never receives a template's parts. */
final class PromoRenderer
{
    /** Raise when a layout changes, so cached sample pictures are drawn again. */
    public const VERSION = 2;

    /**
     * @param  'jpg'|'png'  $format
     * @param  int|null  $width  smaller output for previews, drawn faster; full size without it
     * @param  string|null  $watermark  text repeated across the picture
     */
    public function render(PromoComposition $composition, PromoLook $look, PromoContent $content, PromoRatio $ratio, string $format, ?int $width = null, ?string $watermark = null): string
    {
        if ($ratio === PromoRatio::Story) {
            return $this->story($this->render($composition, $look, $content, PromoRatio::Portrait, 'png', $width, $watermark), $look->paper, $format);
        }
        [$w, $h] = $ratio->size();
        $canvas = new CardCanvas($look->paper, $w, $h, $width === null ? 2 : 1);
        $painter = $composition->painter();
        (new $painter($canvas, $content, $look, $ratio))->paint($composition);
        if ($watermark !== null) {
            $canvas->watermark($watermark);
        }

        return $canvas->encode($format, $width);
    }

    /**
     * A Story reuses the portrait layout, centred on the template's paper: every layout stays as designed, and the
     * bands above and below keep it clear of the app's own buttons. The portrait arrives as PNG so it is not compressed twice.
     */
    private function story(string $portrait, string $paper, string $format): string
    {
        $inner = imagecreatefromstring($portrait) ?: throw new \RuntimeException('The story picture could not be drawn.');
        [$w, $h] = [imagesx($inner), imagesy($inner)];
        [$storyW, $storyH] = PromoRatio::Story->size();
        $height = (int) round($w * $storyH / $storyW);
        $final = imagecreatetruecolor($w, $height);
        [$r, $g, $b] = sscanf($paper, '#%02x%02x%02x');
        imagefill($final, 0, 0, (int) imagecolorallocate($final, $r, $g, $b));
        imagecopy($final, $inner, 0, intdiv($height - $h, 2), 0, 0, $w, $h);
        ob_start();
        try {
            $format === 'png' ? imagepng($final, null, 7) : imagejpeg($final, null, 88);
        } finally {
            $bytes = (string) ob_get_clean();
        }

        return $bytes;
    }
}
