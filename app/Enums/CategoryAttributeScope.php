<?php

namespace App\Enums;

/** Where an attribute's value lives (§4 rule 5). Only `supplier` is used until WP-2.13. */
enum CategoryAttributeScope: string
{
    case Supplier = 'supplier';
    case Album = 'album';
    case Service = 'service';
    case Package = 'package';
}
