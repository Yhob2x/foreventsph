<?php

namespace App\Support\Suppliers;

/**
 * Converts a Facebook Page vanity URL to its Messenger m.me destination.
 * Numeric/profile.php and legacy /pages/ URLs are deliberately not guessed.
 */
final class FacebookMessengerUrl
{
    public static function fromFacebookUrl(?string $facebookUrl): ?string
    {
        if (blank($facebookUrl)) {
            return null;
        }

        $parts = parse_url($facebookUrl);
        $host = strtolower((string) ($parts['host'] ?? ''));
        $host = preg_replace('/^www\./', '', $host);

        if (! in_array($host, ['facebook.com', 'fb.com', 'm.facebook.com'], true)) {
            return null;
        }

        $segments = array_values(array_filter(explode('/', trim((string) ($parts['path'] ?? ''), '/'))));
        $username = $segments[0] ?? '';
        $reserved = ['profile.php', 'pages', 'groups', 'events', 'watch', 'share', 'login', 'marketplace'];

        if ($username === '' || in_array(strtolower($username), $reserved, true)
            || ! preg_match('/^[A-Za-z0-9.]{3,100}$/', $username)) {
            return null;
        }

        return 'https://m.me/'.rawurlencode($username);
    }
}
