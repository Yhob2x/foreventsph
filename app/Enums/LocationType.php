<?php

namespace App\Enums;

enum LocationType: string
{
    case Region = 'region';
    case Province = 'province';
    case City = 'city';
    case Municipality = 'municipality';
    case Barangay = 'barangay';
}
