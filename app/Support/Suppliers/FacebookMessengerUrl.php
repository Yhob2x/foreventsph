<?php

namespace App\Support\Suppliers;

/**
 * Converts a Facebook link to its Messenger m.me destination: by username, or by number for a Page without one
 * (WP-9.11). A personal profile works too (owner decision 2026-12-26, WP-9.12); an admin checks that it belongs to the business.
 * resources/js/lib/supplier/messenger-url.ts mirrors this for the form.
 */
final class FacebookMessengerUrl
{
    public const INVALID = 'Use the link of your Facebook Page or profile, like facebook.com/yourname or facebook.com/profile.php?id=12345. Links to a post, photo or shared item do not work.';

    public const GROUP = 'This link is inside a Facebook group. Open your own Page or profile and copy its link instead.';

    public const SHARE = 'This is a share link, so it does not say whose it is. Type @ and your Facebook username instead, or open your Page or profile in Chrome or Safari and copy the address at the top.';

    /** Why a link cannot be used, for the person who typed it. */
    public static function problem(string $facebookUrl): string
    {
        $path = (string) parse_url($facebookUrl, PHP_URL_PATH);

        return match (true) {
            (bool) preg_match('~^/+groups(/|$)~i', $path) => self::GROUP,
            (bool) preg_match('~^/+share(/|$)~i', $path) => self::SHARE,
            default => self::INVALID,
        };
    }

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

        // A Page without a username: /profile.php?id=N, /people/Name/N or /N.
        parse_str((string) ($parts['query'] ?? ''), $query);
        $number = match (strtolower($username)) {
            'profile.php' => $query['id'] ?? null,
            'people' => $segments[2] ?? null,
            default => $username,
        };
        if (is_string($number) && preg_match('/^[1-9][0-9]{4,19}$/D', $number)) {
            return 'https://m.me/'.$number;
        }

        $reserved = ['pages', 'groups', 'events', 'watch', 'share', 'sharer', 'login', 'marketplace', 'people', 'photo', 'photos', 'reel', 'reels', 'stories', 'story', 'videos', 'hashtag', 'help', 'messages'];

        if ($username === '' || in_array(strtolower($username), $reserved, true)
            // A page username has a letter and is never a script such as profile.php or permalink.php.
            || ! preg_match('/^(?=.*[A-Za-z])[A-Za-z0-9.]{3,100}$/', $username) || preg_match('/\.php$/i', $username)) {
            return null;
        }

        return 'https://m.me/'.rawurlencode($username);
    }
}
