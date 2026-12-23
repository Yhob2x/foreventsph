<?php

namespace App\Enums;

/** Output shapes, with the size of the exported picture in pixels. */
enum PromoRatio: string
{
    case Square = 'square';
    case Portrait = 'portrait';
    case Landscape = 'landscape';
    /** 9:16 for Facebook and Instagram Stories: the portrait layout centred on the template's paper. */
    case Story = 'story';

    /** @return array{int, int} */
    public function size(): array
    {
        return match ($this) {
            self::Square => [1080, 1080],
            self::Portrait => [1080, 1350],
            self::Landscape => [1200, 630],
            self::Story => [1080, 1920],
        };
    }
}
