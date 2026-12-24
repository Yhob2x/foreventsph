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

        if (! in_array($host, ['facebook.com', 'fb.com', 'm.facebook.com', 'web.facebook.com'], true)) {
            return null;
        }

        // A browser resolves "/page/../other" to another Page than the first part names.
        if (preg_match('~(^|/)\.{1,2}(/|$)~', str_replace('\\', '/', rawurldecode((string) ($parts['path'] ?? ''))))) {
            return null;
        }

        $segments = array_values(array_filter(explode('/', trim((string) ($parts['path'] ?? ''), '/'))));
        $username = $segments[0] ?? '';
        $reserved = ['pages', 'groups', 'events', 'watch', 'share', 'sharer', 'login', 'marketplace', 'people', 'photo', 'photos', 'reel', 'reels', 'stories', 'story', 'videos', 'hashtag', 'help', 'messages'];

        if ($username === '' || in_array(strtolower($username), $reserved, true)
            // A page username has a letter and is never a script such as profile.php or permalink.php.
            || ! preg_match('/^(?=.*[A-Za-z])[A-Za-z0-9.]{3,100}$/', $username) || preg_match('/\.php$/i', $username)) {
            return null;
        }

        return 'https://m.me/'.rawurlencode($username);
    }
}
