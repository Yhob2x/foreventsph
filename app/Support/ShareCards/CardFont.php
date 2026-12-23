<?php

namespace App\Support\ShareCards;

/** Fonts drawn on share cards and promo designs (all SIL OFL; licences beside the files). */
enum CardFont: string
{
    case Sans = 'SourceSans3-Regular';
    case SansSemibold = 'SourceSans3-Semibold';
    case SansBold = 'SourceSans3-Bold';
    case Serif = 'DMSerifDisplay-Regular';
    case SerifItalic = 'DMSerifDisplay-Italic';
    case Roman = 'Marcellus-Regular';
    case Geometric = 'Poppins-SemiBold';
    case Poster = 'Anton-Regular';
    case Script = 'GreatVibes-Regular';
    case Fashion = 'AbrilFatface-Regular';
    case Fine = 'Italiana-Regular';
    case Neon = 'Monoton-Regular';

    /** GD needs an absolute path. */
    public function path(): string
    {
        return resource_path("fonts/share-cards/{$this->value}.ttf");
    }
}
