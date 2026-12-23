<?php

namespace App\Enums;

/** Design of a social share card. Labels live in resources/js/components/supplier/share-card-dialog.tsx. */
enum ShareCardTemplate: string
{
    case Editorial = 'editorial';
    case Minimalist = 'minimalist';
    case Modern = 'modern';
    case Luxury = 'luxury';
    case Bold = 'bold';
}
