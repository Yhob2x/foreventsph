@php
    // Server-rendered meta tags (ADR-0007, no SSR): controllers pass `meta` through Inertia view data.
    $meta = $meta ?? [];
    $title = $meta['title'] ?? 'foreventsPh — Event suppliers in City of Kabankalan';
    $description = $meta['description'] ?? 'foreventsPh helps you discover trusted event suppliers in City of Kabankalan, Negros Occidental.';
@endphp
<!DOCTYPE html>
<html lang="en-PH">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
        <meta name="theme-color" content="#FFFFFF">
        <meta name="apple-mobile-web-app-title" content="foreventsPh">
        {{-- Provisional favicon: final logo artwork pending owner approval. --}}
        <link rel="icon" type="image/svg+xml" href="/favicon.svg">
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
        <link rel="manifest" href="/manifest.webmanifest">
        {{-- Not ready for search engines. Remove before public launch (docs/DEPLOYMENT.md). --}}
        <meta name="robots" content="noindex, nofollow">

        <title>{{ $title }}</title>
        <meta name="description" content="{{ $description }}">
        <meta property="og:type" content="website">
        <meta property="og:site_name" content="foreventsPh">
        <meta property="og:title" content="{{ $title }}">
        <meta property="og:description" content="{{ $description }}">
        @isset($meta['url'])
            <link rel="canonical" href="{{ $meta['url'] }}">
            <meta property="og:url" content="{{ $meta['url'] }}">
        @endisset
        @isset($meta['image'])
            <meta property="og:image" content="{{ $meta['image'] }}">
            @isset($meta['image_width'])<meta property="og:image:width" content="{{ $meta['image_width'] }}"><meta property="og:image:height" content="{{ $meta['image_height'] }}">@endisset

            @isset($meta['image_alt'])<meta property="og:image:alt" content="{{ $meta['image_alt'] }}">@endisset
        @endisset
        <meta name="twitter:card" content="{{ isset($meta['image']) ? 'summary_large_image' : 'summary' }}">

        {{-- The signed-in areas load their layout separately (layout-for.ts); naming it here saves a round trip. --}}
        @php(preg_match('#^(admin|supplier)/(?!login$|invite$|welcome$)#', $page['component'], $area))
        @viteReactRefresh
        @vite(['resources/js/app.tsx', ...($area ? ["resources/js/layouts/{$area[1]}-layout.tsx"] : []), "resources/js/pages/{$page['component']}.tsx"])
    </head>
    <body>
        <x-inertia::app />
    </body>
</html>
