<?php

namespace App\Enums;

enum CategoryAttributeValueType: string
{
    case Single = 'single';
    case Multi = 'multi';
    case Integer = 'integer';
    case Boolean = 'boolean';
    /** Short free text (≤120 chars); service and package specs only, never a filter (WP-2.13). */
    case Text = 'text';

    public const TEXT_MAX = 120;

    public function hasOptions(): bool
    {
        return $this === self::Single || $this === self::Multi;
    }
}
