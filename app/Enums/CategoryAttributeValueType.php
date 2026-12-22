<?php

namespace App\Enums;

enum CategoryAttributeValueType: string
{
    case Single = 'single';
    case Multi = 'multi';
    case Integer = 'integer';
    case Boolean = 'boolean';

    public function hasOptions(): bool
    {
        return $this === self::Single || $this === self::Multi;
    }
}
