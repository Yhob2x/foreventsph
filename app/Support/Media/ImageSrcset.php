<?php

namespace App\Support\Media;

use Illuminate\Support\Facades\Storage;

/**
 * Builds an HTML `srcset` from a media asset's processed WebP variants (thumb 400w, card 800w,
 * large 1600w; smaller originals give narrower variants). Only variant URLs and widths leave the server.
 */
final class ImageSrcset
{
    /** @param array<string, mixed>|null $variants */
    public static function from(?array $variants): ?string
    {
        $entries = [];
        foreach (['thumb', 'card', 'large'] as $name) {
            $variant = $variants[$name] ?? null;
            if (! is_array($variant) || ! isset($variant['path'], $variant['width'])) {
                continue;
            }
            $width = (int) $variant['width'];
            // Small originals give several variants of the same width; keep one per width.
            $entries[$width] = Storage::disk($variant['disk'] ?? 'public')->url($variant['path'])." {$width}w";
        }

        return $entries === [] ? null : implode(', ', $entries);
    }
}
