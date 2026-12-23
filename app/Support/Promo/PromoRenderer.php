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
        [$w, $h] = $ratio->size();
        $canvas = new CardCanvas($look->paper, $w, $h, $width === null ? 2 : 1);
        $painter = $composition->painter();
        (new $painter($canvas, $content, $look, $ratio))->paint($composition);
        if ($watermark !== null) {
            $canvas->watermark($watermark);
        }

        return $canvas->encode($format, $width);
    }
}
