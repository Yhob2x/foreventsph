<?php

namespace App\Enums;

/** Profile emphasis for a category (category architecture §7); the supplier's primary category decides it. */
enum CategoryPresentation: string
{
    case Gallery = 'gallery';
    case Menu = 'menu';
    case Venue = 'venue';
    case Catalog = 'catalog';
    case Performer = 'performer';
}
