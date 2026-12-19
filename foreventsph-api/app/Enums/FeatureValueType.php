<?php

namespace App\Enums;

enum FeatureValueType: string
{
    case Integer = 'integer';
    case Boolean = 'boolean';
    case Enum = 'enum';
}
