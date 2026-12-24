<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Baseline browser security headers on every response; HSTS only over HTTPS, so local http keeps working. */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        $headers = $response->headers;
        $headers->set('X-Content-Type-Options', 'nosniff');
        $headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        // No other site may frame foreventsPh pages (clickjacking).
        $headers->set('X-Frame-Options', 'SAMEORIGIN');
        $headers->set('Permissions-Policy', 'camera=(), geolocation=(), microphone=(), payment=(), usb=()');
        // Not while Vite serves the pages (its own address and inline code), nor on Laravel's debug error page (inline code).
        if (! is_file(public_path('hot')) && ! (config('app.debug') && $response->getStatusCode() >= 500)) {
            $headers->set('Content-Security-Policy', self::contentSecurityPolicy());
        }
        if ($request->isSecure()) {
            $headers->set('Strict-Transport-Security', 'max-age=31536000');
        }

        return $response;
    }

    /** What a page may load. A new outside source (a video player, a map) must be added here, or the browser blocks it. */
    private static function contentSecurityPolicy(): string
    {
        // Public photos; another host than the site once they move to object storage.
        $media = parse_url((string) config('filesystems.disks.public.url'));
        $photos = isset($media['host']) ? ' '.($media['scheme'] ?? 'https').'://'.$media['host'].(isset($media['port']) ? ':'.$media['port'] : '') : '';

        return implode('; ', [
            "default-src 'self'",
            "script-src 'self' https://accounts.google.com/gsi/client",
            // Inline styles: React style props, Radix, the Inertia progress bar and Google's button.
            "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
            "img-src 'self' data: blob:".$photos,
            "connect-src 'self' https://accounts.google.com/gsi/",
            // Google's sign-in button and the players of VideoLink.
            'frame-src https://accounts.google.com/gsi/ https://www.youtube-nocookie.com https://player.vimeo.com https://www.facebook.com',
            // The HEIC photo converter.
            "worker-src 'self' blob:",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'self'",
        ]);
    }
}
