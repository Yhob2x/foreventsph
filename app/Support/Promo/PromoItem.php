<?php

namespace App\Support\Promo;

use Closure;

/** One piece of a column of text (PromoPainter::stack()): how tall it is, and how to draw it. */
final readonly class PromoItem
{
    /**
     * @param  Closure(float $scale, float $width): float  $height
     * @param  Closure(float $x, float $y, float $width, float $scale, string $align): void  $draw
     * @param  float  $gap  space above it, unless it comes first
     * @param  bool  $optional  left out as the last resort when a column is too full
     */
    public function __construct(public Closure $height, public Closure $draw, public float $gap = 20, public bool $optional = false) {}
}
