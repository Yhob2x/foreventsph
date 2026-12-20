<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Api\Public\SupplierDiscoveryController;
use App\Models\Supplier;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

/**
 * Link-preview page for social sharing. Facebook and other crawlers do not run the React app,
 * so this returns a tiny HTML page with Open Graph tags; people are sent on to the SPA page.
 * Reuses the public supplier endpoint, so only publicly visible data and photos can appear.
 */
class SharePreviewController extends Controller
{
    public function supplier(Request $request, Supplier $supplier): Response
    {
        $data = app(SupplierDiscoveryController::class)->show($supplier)->resolve($request);

        $portfolio = collect($data['portfolio'] ?? [])->map(fn ($item) => (array) $item);
        $photoId = (string) $request->query('photo', '');
        $photo = $photoId !== '' ? $portfolio->firstWhere('id', $photoId) : null;
        $image = $photo['image_url'] ?? $data['cover_url'] ?? $portfolio->first()['image_url'] ?? null;

        $title = ($photo['caption'] ?? null) ? "{$photo['caption']} · {$data['name']} on foreventsPh" : "{$data['name']} on foreventsPh";
        $description = Str::limit(trim((string) ($data['tagline'] ?: $data['description'] ?: 'Event supplier in Negros on foreventsPh.')), 200);
        $target = rtrim((string) config('app.frontend_url'), '/').'/suppliers/'.rawurlencode($data['slug']).($photo ? '#photo-'.rawurlencode($photo['id']) : '');
        // Built from APP_URL, not the request: behind a proxy the request can read as http or an internal host.
        $shareUrl = rtrim((string) config('app.url'), '/').'/share/suppliers/'.rawurlencode($data['slug']).($photo ? '?photo='.rawurlencode($photo['id']) : '');

        $meta = [
            'og:type' => 'website',
            'og:site_name' => 'foreventsPh',
            'og:title' => $title,
            'og:description' => $description,
            'og:url' => $shareUrl,
            'og:image' => $image,
            'og:image:alt' => $photo['alt_text'] ?? null,
            'twitter:card' => $image ? 'summary_large_image' : 'summary',
        ];
        $tags = collect($meta)->filter()->map(fn ($value, $key) => '<meta property="'.e($key).'" content="'.e($value).'">')->implode("\n    ");

        $html = <<<HTML
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>{$this->e($title)}</title>
    <meta name="description" content="{$this->e($description)}">
    {$tags}
    <script>location.replace({$this->js($target)})</script>
</head>
<body>
    <p><a href="{$this->e($target)}">Open {$this->e($data['name'])} on foreventsPh</a></p>
</body>
</html>
HTML;

        return response($html, 200, ['Content-Type' => 'text/html; charset=UTF-8']);
    }

    private function js(string $value): string
    {
        return json_encode($value, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES);
    }

    private function e(?string $value): string
    {
        return e((string) $value);
    }
}
