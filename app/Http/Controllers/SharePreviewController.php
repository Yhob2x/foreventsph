<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Api\Public\SupplierDiscoveryController;
use App\Models\Supplier;
use App\Services\Suppliers\ShareCardService;
use App\Support\ShareCards\CardCanvas;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

/**
 * Link-preview page for social sharing. Facebook and other crawlers do not run the React app,
 * so this returns a tiny HTML page with Open Graph tags; people are sent on to the supplier page.
 * Reuses the public supplier endpoint, so only publicly visible data and photos can appear.
 */
class SharePreviewController extends Controller
{
    public function supplier(Request $request, Supplier $supplier, ShareCardService $cards): Response
    {
        $data = app(SupplierDiscoveryController::class)->show($supplier)->resolve($request);

        $portfolio = collect($data['portfolio'] ?? [])->map(fn ($item) => (array) $item);
        ['template' => $template, 'photo' => $photoId, 'feature' => $feature] = ShareCardController::choices($request);
        $photo = $photoId !== null ? $portfolio->firstWhere('id', $photoId) : null;
        $feature = $photo === null && $portfolio->contains('id', $feature) ? $feature : null;
        $image = $cards->imageUrl($supplier, $cards->card($supplier, $template, $photo['id'] ?? null, $feature), $feature);

        $title = ($photo['caption'] ?? null) ? "{$photo['caption']} · {$data['name']} on foreventsPh" : "{$data['name']} on foreventsPh";
        $description = Str::limit(trim((string) ($data['tagline'] ?: $data['description'] ?: 'Event supplier in Negros on foreventsPh.')), 200);
        $ref = RankingController::shareRef($request);
        $target = rtrim((string) config('app.url'), '/').'/suppliers/'.rawurlencode($data['slug']).($ref ? '?ref='.$ref : '').($photo ? '#photo-'.rawurlencode($photo['id']) : '');
        // Built from APP_URL, not the request: behind a proxy the request can read as http or an internal host.
        $shareUrl = rtrim((string) config('app.url'), '/').'/share/suppliers/'.rawurlencode($data['slug']);
        // Facebook reads the page again at og:url, so the supplier's choices must be in it.
        $choices = http_build_query(array_filter(['photo' => $photo['id'] ?? null, 'feature' => $feature, 'template' => $template?->value, 'ref' => $ref]));
        $shareUrl .= $choices === '' ? '' : "?{$choices}";

        $meta = [
            'og:type' => 'website',
            'og:site_name' => 'foreventsPh',
            'og:title' => $title,
            'og:description' => $description,
            'og:url' => $shareUrl,
            'og:image' => $image,
            'og:image:type' => 'image/jpeg',
            'og:image:width' => CardCanvas::WIDTH,
            'og:image:height' => CardCanvas::HEIGHT,
            'og:image:alt' => $photo['alt_text'] ?? "{$data['name']} on foreventsPh",
            'twitter:card' => 'summary_large_image',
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
