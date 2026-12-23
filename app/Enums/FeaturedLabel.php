<?php

namespace App\Enums;

/** The visible label of a paid placement (§2.2, OD-07). It never changes organic order. */
enum FeaturedLabel: string
{
    case Featured = 'Featured';
    case Sponsored = 'Sponsored';
}
