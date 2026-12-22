<?php

namespace App\Enums;

/** How an album shows its items. `pairs` (before/after) arrives with WP-2.13. */
enum AlbumLayout: string
{
    case Gallery = 'gallery';
}
