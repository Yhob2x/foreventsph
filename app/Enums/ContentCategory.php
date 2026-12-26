<?php

namespace App\Enums;

/** Step 1 of the Content Studio. */
enum ContentCategory: string
{
    case Marketplace = 'marketplace';
    case Supplier = 'supplier';
    case Education = 'education';
    case Platform = 'platform';
    case Seasonal = 'seasonal';

    public function label(): string
    {
        return match ($this) {
            self::Marketplace => 'Marketplace',
            self::Supplier => 'Supplier promotion',
            self::Education => 'Customer education',
            self::Platform => 'About foreventsPh',
            self::Seasonal => 'Seasonal',
        };
    }

    public function description(): string
    {
        return match ($this) {
            self::Marketplace => 'Rankings, new suppliers and figures from recorded activity.',
            self::Supplier => 'One business, its work or a place, with its public details.',
            self::Education => 'Planning tips, guides and checklists.',
            self::Platform => 'How foreventsPh works, news and milestones.',
            self::Seasonal => 'Weddings, graduations, fiestas and other seasons.',
        };
    }
}
