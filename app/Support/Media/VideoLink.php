<?php

namespace App\Support\Media;

/**
 * Allowlisted video links (BR-068): YouTube, Vimeo and Facebook only, never uploads. A link is
 * normalized to one canonical URL for storage; the embed URL is built from it when shown.
 */
final class VideoLink
{
    /** @return array{provider: string, url: string, embed_url: string}|null */
    public static function parse(?string $url): ?array
    {
        $parts = is_string($url) ? parse_url(trim($url)) : false;
        if (! is_array($parts) || ! in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)) {
            return null;
        }
        $host = preg_replace('/^(www\.|m\.)/', '', strtolower($parts['host'] ?? ''));
        $path = $parts['path'] ?? '';
        parse_str($parts['query'] ?? '', $query);

        $youtube = match (true) {
            $host === 'youtu.be' => self::segment($path, 0),
            $host === 'youtube.com' && $path === '/watch' => is_string($query['v'] ?? null) ? $query['v'] : null,
            $host === 'youtube.com' && preg_match('#^/(shorts|live)/#', $path) === 1 => self::segment($path, 1),
            default => null,
        };
        if ($youtube !== null) {
            return preg_match('/^[A-Za-z0-9_-]{11}$/', $youtube) ? [
                'provider' => 'youtube',
                'url' => "https://www.youtube.com/watch?v={$youtube}",
                'embed_url' => "https://www.youtube-nocookie.com/embed/{$youtube}",
            ] : null;
        }

        if ($host === 'vimeo.com' || $host === 'player.vimeo.com') {
            $id = $host === 'vimeo.com' ? self::segment($path, 0) : (self::segment($path, 0) === 'video' ? self::segment($path, 1) : null);

            // An unlisted video plays only with its key: vimeo.com/{id}/{key} or ?h={key}.
            $key = $host === 'vimeo.com' ? (self::segment($path, 1) ?? $query['h'] ?? null) : ($query['h'] ?? null);
            $key = is_string($key) && preg_match('/^[a-f0-9]{6,20}$/', $key) ? $key : null;

            return $id !== null && preg_match('/^\d{1,12}$/', $id) ? [
                'provider' => 'vimeo',
                'url' => "https://vimeo.com/{$id}".($key ? "/{$key}" : ''),
                'embed_url' => "https://player.vimeo.com/video/{$id}".($key ? "?h={$key}" : ''),
            ] : null;
        }

        $watchId = is_string($query['v'] ?? null) && preg_match('/^\d{1,20}$/', $query['v']) ? $query['v'] : null;
        $facebook = match (true) {
            $host === 'facebook.com' && rtrim($path, '/') === '/watch' && $watchId !== null => "https://www.facebook.com/watch/?v={$watchId}",
            $host === 'facebook.com' && preg_match('#^/[A-Za-z0-9.\-]+/videos/(\d{1,20})/?$#', $path, $m) === 1 => "https://www.facebook.com/watch/?v={$m[1]}",
            $host === 'facebook.com' && preg_match('#^/reel/(\d{1,20})/?$#', $path, $m) === 1 => "https://www.facebook.com/reel/{$m[1]}",
            $host === 'fb.watch' && preg_match('#^/([A-Za-z0-9_-]{4,20})/?$#', $path, $m) === 1 => "https://fb.watch/{$m[1]}/",
            default => null,
        };
        if ($facebook !== null) {
            return [
                'provider' => 'facebook',
                'url' => $facebook,
                'embed_url' => 'https://www.facebook.com/plugins/video.php?href='.rawurlencode($facebook).'&show_text=false',
            ];
        }

        return null;
    }

    private static function segment(string $path, int $index): ?string
    {
        $segments = array_values(array_filter(explode('/', $path), fn ($s) => $s !== ''));

        return $segments[$index] ?? null;
    }
}
