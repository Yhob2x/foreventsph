<?php

namespace App\Support\ShareCards;

use App\Enums\ShareCardTemplate;
use App\Models\SupplierCategory;

/**
 * How a supplier category changes every template: photo share and shape, side, accent colour and the
 * template suggested first. Categories an admin adds later fall back to their profile presentation.
 */
final readonly class ShareCardStyle
{
    private function __construct(
        public ShareCardTemplate $template,
        /** Part of the card's width the photo takes on a profile card. */
        public float $photoShare,
        /** rect | rounded | arch | slant */
        public string $shape,
        public bool $photoLeft,
        /** Readable (4.5:1) on white and under white text. */
        public string $accent,
        public bool $dark = false,
        public bool $italic = false,
        public string $cta = 'Discover this supplier',
    ) {}

    public static function for(?SupplierCategory $category): self
    {
        return match ($category?->slug) {
            'photography', 'videography' => new self(ShareCardTemplate::Editorial, 0.62, 'rect', false, '#0F766E', cta: 'View portfolio'),
            'catering', 'cakes-desserts' => new self(ShareCardTemplate::Minimalist, 0.54, 'rounded', true, '#A8401C'),
            'venues' => new self(ShareCardTemplate::Editorial, 0.6, 'rect', true, '#4A6148'),
            'event-styling-florists' => new self(ShareCardTemplate::Editorial, 0.5, 'arch', false, '#9C3D5A', italic: true, cta: 'View portfolio'),
            'hair-makeup' => new self(ShareCardTemplate::Luxury, 0.5, 'arch', true, '#8A3F4C', cta: 'View portfolio'),
            'sounds-lights' => new self(ShareCardTemplate::Modern, 0.58, 'slant', false, '#0B6B7A', dark: true),
            'hosts-entertainment' => new self(ShareCardTemplate::Bold, 0.56, 'slant', false, '#B3261E', dark: true),
            'transportation' => new self(ShareCardTemplate::Modern, 0.58, 'slant', true, '#1F4E79'),
            default => match ($category?->presentation?->value) {
                'menu' => new self(ShareCardTemplate::Minimalist, 0.54, 'rounded', true, '#A8401C'),
                'performer' => new self(ShareCardTemplate::Bold, 0.56, 'slant', false, '#B3261E', dark: true),
                'gallery' => new self(ShareCardTemplate::Editorial, 0.56, 'rect', false, '#0F766E', cta: 'View portfolio'),
                default => new self(ShareCardTemplate::Minimalist, 0.52, 'rounded', false, '#0F766E'),
            },
        };
    }
}
