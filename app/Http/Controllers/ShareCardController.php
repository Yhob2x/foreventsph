<?php

namespace App\Http\Controllers;

use App\Enums\ShareCardTemplate;
use App\Http\Controllers\Api\Public\SupplierDiscoveryController;
use App\Models\Supplier;
use App\Services\Suppliers\ShareCardService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * The share card picture: `og:image` for link previews, and the preview and PNG download in the supplier's
 * share dialog. No session or cookies, so browsers and proxies may cache it.
 */
class ShareCardController extends Controller
{
    public function __invoke(Request $request, string $slug, ShareCardService $cards): Response
    {
        $supplier = Supplier::query()->where('slug', $slug)->firstOrFail();
        app(SupplierDiscoveryController::class)->show($supplier); // 404 unless public; loads the public relations

        ['template' => $template, 'photo' => $photo, 'feature' => $feature] = self::choices($request);
        $card = $cards->card($supplier, $template, $photo, $feature);
        $format = $request->query('format') === 'png' ? 'png' : 'jpg';

        $response = response('', 200, ['Content-Type' => $format === 'png' ? 'image/png' : 'image/jpeg'])
            ->setCache(['public' => true, 'max_age' => 3600, 'etag' => $card->hash().$format]);
        if (! $response->isNotModified($request)) {
            $response->setContent($cards->image($supplier, $card, $format));
        }

        return $response;
    }

    /**
     * The supplier's choices in a share link or card address; anything unknown counts as not chosen.
     *
     * @return array{template: ?ShareCardTemplate, photo: ?string, feature: ?string}
     */
    public static function choices(Request $request): array
    {
        $value = fn (string $key): ?string => is_string($request->query($key)) && $request->query($key) !== '' ? $request->query($key) : null;

        return ['template' => ShareCardTemplate::tryFrom($value('template') ?? ''), 'photo' => $value('photo'), 'feature' => $value('feature')];
    }
}
