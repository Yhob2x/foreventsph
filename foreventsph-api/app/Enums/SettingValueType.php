<?php

namespace App\Enums;

enum SettingValueType: string
{
    case Integer = 'integer';
    case Decimal = 'decimal';
    case Boolean = 'boolean';
    case String = 'string';
    case Json = 'json';
}
