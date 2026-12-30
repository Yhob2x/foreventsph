@php
    // Server-rendered meta tags (ADR-0007, no SSR): controllers pass `meta` through Inertia view data.
    $meta = $meta ?? [];
    $title = $meta['title'] ?? 'foreventsPh | Event suppliers in Negros';
    $description = $meta['description'] ?? 'foreventsPh helps you discover event suppliers in Negros.';
@endphp
<!DOCTYPE html>
<html lang="en-PH">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
        <meta name="theme-color" content="#FFFFFF">
        <meta name="apple-mobile-web-app-title" content="foreventsPh">
        <link rel="icon" type="image/svg+xml" href="/favicon.svg">
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
        <link rel="manifest" href="/manifest.webmanifest">
        {{-- Closed until launch (SEARCH_ENGINES_ALLOWED), then open for public pages only: those a controller gives an address, and three fixed ones. `noindex`: a page with too little on it yet (WP-5.2). --}}
        @unless (config('app.search_engines') && empty($meta['noindex']) && (isset($meta['url']) || in_array($page['component'], ['contact', 'help', 'terms', 'privacy'], true)))
            <meta name="robots" content="noindex, nofollow">
        @endunless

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
        @else
            <meta property="og:image" content="{{ url('/share-default.png') }}">
            <meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
            <meta property="og:image:alt" content="foreventsPh, event suppliers in Negros">
        @endisset
        <meta name="twitter:card" content="summary_large_image">

        {{-- Facts for search engines (schema.org), only what the page shows. JSON_HEX_TAG: a name cannot close the tag. --}}
        @isset($facts)
            <script type="application/ld+json">{!! json_encode($facts, JSON_HEX_TAG | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR) !!}</script>
        @endisset

        {{-- The page's first API requests, so they do not wait for the scripts (PageController). `use-credentials` matches lib/api.ts. --}}
        @foreach ($preload ?? [] as $url)
            <link rel="preload" as="fetch" crossorigin="use-credentials" href="{{ $url }}">
        @endforeach

        {{-- The first photo of home or a supplier. Home's sizes are IMAGE_SIZES.grid (image-sizes.ts); with other sizes the browser would load it twice. --}}
        @isset($firstPhoto)
            <link rel="preload" as="image" imagesrcset="{{ $firstPhoto }}" imagesizes="{{ $firstPhotoSizes ?? '(min-width:1536px) 20vw, (min-width:1280px) 25vw, (min-width:1024px) 33vw, 50vw' }}">
        @endisset
        {{-- The signed-in areas load their layout separately (layout-for.ts); naming it here saves a round trip. --}}
        @php(preg_match('#^(admin|supplier)/(?!login$|invite$|welcome$)#', $page['component'], $area))
        @viteReactRefresh
        @vite(['resources/js/app.tsx', ...($area ? ["resources/js/layouts/{$area[1]}-layout.tsx"] : []), "resources/js/pages/{$page['component']}.tsx"])
    </head>
    <body>
        {{-- <x-inertia::app /> without SSR, plus JSON_HEX_TAG: its plain JSON lets a name like "<!--<script>" swallow the rest of the page. --}}
        <script data-page="app" type="application/json">{!! json_encode($page, JSON_HEX_TAG | JSON_THROW_ON_ERROR) !!}</script><div id="app"></div>
        {{-- The bar every page has, until the scripts draw the page (app.css hides it then); the message is for scripts that never arrive. --}}
        <div class="boot">
            <div aria-hidden="true" class="h-16 border-b border-border">
                @unless ($area)
                    <div class="mx-auto flex h-full max-w-[1600px] items-center px-4 text-lg font-bold tracking-tight sm:px-6 sm:text-xl lg:px-8"><span class="inline-flex items-center gap-1 sm:gap-1.5"><img src="/logo-mark.svg" alt="" width="25" height="22" class="h-[1.1em] w-auto shrink-0"><span>forevents<span class="text-brand-strong">Ph</span></span></span></div>
                @endunless
            </div>
            <p class="boot-late px-4 py-16 text-center text-muted-foreground">This is taking longer than usual. Check your connection, then <a href="" class="font-semibold text-brand-strong underline">reload the page</a>.</p>
            <noscript><p class="px-4 text-center">foreventsPh needs JavaScript. Turn it on in your browser, then reload the page.</p></noscript>
        </div>
    </body>
</html>
