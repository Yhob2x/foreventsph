<?php

namespace App\Enums;

/** Colour variations a supplier can choose for any template instead of its own colours. */
enum PromoPalette: string
{
    case Ivory = 'ivory';
    case Forest = 'forest';
    case Burgundy = 'burgundy';
    case Noir = 'noir';
    case Sand = 'sand';
    case Blush = 'blush';
    case Navy = 'navy';
    case Clay = 'clay';

    public function label(): string
    {
        return match ($this) {
            self::Ivory => 'Ivory and ink', self::Forest => 'Forest', self::Burgundy => 'Burgundy', self::Noir => 'Black and gold',
            self::Sand => 'Sand', self::Blush => 'Blush', self::Navy => 'Navy', self::Clay => 'Clay',
        };
    }

    /** @return array{paper: string, ink: string, muted: string, accent: string, soft: string} */
    public function colors(): array
    {
        return array_combine(['paper', 'ink', 'muted', 'accent', 'soft'], match ($this) {
            self::Ivory => ['#F6F4EF', '#1C1B19', '#5C5851', '#3A3833', '#E3DED3'],
            self::Forest => ['#1F3129', '#F4F1E8', '#C9D0C5', '#D8C3A0', '#3B5146'],
            self::Burgundy => ['#3A0712', '#F8F1EC', '#DDC3C0', '#E6B9A6', '#5B1E2A'],
            self::Noir => ['#131211', '#F5F1E8', '#BDB6A8', '#CFAE70', '#2C2A26'],
            self::Sand => ['#E9DFD0', '#2E2520', '#65574B', '#8A4B2F', '#F7F1E7'],
            self::Blush => ['#F8ECE8', '#3B2027', '#775059', '#A23E58', '#EBCFC9'],
            self::Navy => ['#14233D', '#F5F2EA', '#BCC6D6', '#E0B872', '#2C3F60'],
            self::Clay => ['#FBF6F0', '#33211A', '#70574B', '#B4512E', '#EBD2C2'],
        });
    }
}
