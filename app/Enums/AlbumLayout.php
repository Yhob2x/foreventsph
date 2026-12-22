<?php

namespace App\Enums;

/** How an album shows its items. `pairs` (WP-2.13): odd items are "before", even items "after". */
enum AlbumLayout: string
{
    case Gallery = 'gallery';
    case Pairs = 'pairs';
}
