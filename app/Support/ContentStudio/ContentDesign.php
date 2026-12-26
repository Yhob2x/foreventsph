<?php

namespace App\Support\ContentStudio;

use App\Enums\ContentLayout;

/**
 * What an admin can change on a post: texts, colors, type, photos with their crop, and the optional sections. Names,
 * places and figures are not here: they come from the data snapshot.
 */
final class ContentDesign
{
    public const LIMITS = ['headline' => 80, 'subtitle' => 120, 'description' => 240, 'footer' => 70, 'cta' => 40];

    public const MAX_POINTS = 6;

    public const POINT_LENGTH = 100;

    /** paper, ink, muted, accent, line and soft (empty photo places); `mark` colors the logo on dark paper. */
    public const PALETTES = [
        'white' => ['label' => 'White', 'paper' => '#FFFFFF', 'ink' => '#20231D', 'muted' => '#5B6057', 'accent' => '#0F766E', 'line' => '#DDE0DA', 'soft' => '#EEF1EE', 'mark' => null],
        'mist' => ['label' => 'Mist', 'paper' => '#F0F5F3', 'ink' => '#20231D', 'muted' => '#55605B', 'accent' => '#0F766E', 'line' => '#CBD8D3', 'soft' => '#DFEAE6', 'mark' => null],
        'teal' => ['label' => 'Teal', 'paper' => '#0F766E', 'ink' => '#FFFFFF', 'muted' => '#DDF1EE', 'accent' => '#FFFFFF', 'line' => '#4C9C95', 'soft' => '#1C837B', 'mark' => '#FFFFFF'],
        'charcoal' => ['label' => 'Charcoal', 'paper' => '#20231D', 'ink' => '#FFFFFF', 'muted' => '#C9CDC5', 'accent' => '#6FD0C5', 'line' => '#4A4E45', 'soft' => '#30342C', 'mark' => '#FFFFFF'],
    ];

    public const TYPOGRAPHY = ['editorial' => 'Editorial (serif headline)', 'modern' => 'Modern (bold sans)', 'geometric' => 'Geometric'];

    /**
     * Texts of the layout only, trimmed; unknown keys are gone.
     *
     * @param  array<string, mixed>  $design
     * @return array<string, mixed>
     */
    public static function normalize(array $design, ContentLayout $layout): array
    {
        $texts = [];
        foreach (array_keys(self::LIMITS) as $field) {
            $texts[$field] = in_array($field, $layout->fields(), true) ? trim((string) ($design[$field] ?? '')) : '';
        }

        return $texts + [
            'points' => in_array('points', $layout->fields(), true)
                ? array_values(array_filter(array_map(fn ($point) => trim((string) $point), $design['points'] ?? []), fn (string $point) => $point !== '')) : [],
            'palette' => $design['palette'], 'typography' => $design['typography'],
            'hidden' => array_values(array_intersect($design['hidden'] ?? [], $layout === ContentLayout::MarketplaceStatistics ? $design['hidden'] ?? [] : array_keys($layout->sections()))),
            'photos' => array_map(fn (array $photo) => [
                'id' => $photo['id'], 'x' => round((float) ($photo['x'] ?? 0.5), 3), 'y' => round((float) ($photo['y'] ?? 0.38), 3), 'zoom' => round((float) ($photo['zoom'] ?? 1), 2),
            ], array_slice(array_values($design['photos'] ?? []), 0, $layout->photos())),
        ];
    }

    /** All free texts, for the claim check. @return array<string, string> */
    public static function texts(array $design): array
    {
        return array_filter(array_intersect_key($design, self::LIMITS) + array_combine(array_map(fn (int $i) => "points.{$i}", array_keys($design['points'] ?? [])), $design['points'] ?? []));
    }
}
