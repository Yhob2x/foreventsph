<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Api\Public\SupplierActivityController;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Services\Rankings\SupplierRankingService;
use App\Support\LocalDate;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Public supplier rankings (owner request 2026-12-24): the hub, one list (optionally by category and town), and the
 * share page and picture of a rank a supplier holds now. A rank no longer held is 404 on every request.
 */
class RankingController extends Controller
{
    public function hub(SupplierRankingService $rankings): Response
    {
        $hub = $rankings->hub();
        $lists = collect(SupplierRankingService::LISTS)->only($hub['lists'])->map(fn ($list, $key) => [
            'key' => $key, 'title' => SupplierRankingService::title($key), 'rules' => $list['rules'],
        ])->values()->all();

        return Inertia::render('public/rankings', [...$hub, 'lists' => $lists, 'minimum' => SupplierRankingService::MIN_ELIGIBLE])
            ->withViewData('meta', [
                'title' => 'Supplier rankings | foreventsPh',
                'description' => 'Event suppliers in Negros ranked by real activity on foreventsPh: appreciations, saves and profile views. Rankings are never paid for.',
                'url' => url('/rankings'),
            ]);
    }

    public function show(Request $request, string $list, SupplierRankingService $rankings): Response
    {
        [$category, $town] = $this->scope($request);
        $title = SupplierRankingService::title($list, $category, $town);

        return Inertia::render('public/ranking', [
            'list' => $list,
            'title' => $title,
            'rules' => SupplierRankingService::LISTS[$list]['rules'],
            'minimum' => SupplierRankingService::MIN_ELIGIBLE,
            ...$rankings->list($list, $category, $town),
        ])->withViewData('meta', [
            'title' => "{$title} | foreventsPh",
            'description' => SupplierRankingService::LISTS[$list]['rules'][0].' Rankings are never paid for.',
            'url' => self::listUrl($list, $category, $town),
        ]);
    }

    /** Link-preview page for a held rank: Open Graph tags with the card, then on to the list. */
    public function share(Request $request, string $list, string $slug, SupplierRankingService $rankings): HttpResponse
    {
        [$supplier, $rank, $title, $category, $town] = $this->held($request, $list, $slug, $rankings);
        $base = rtrim((string) config('app.url'), '/');
        $query = self::query($category, $town);
        $ref = self::shareRef($request);
        // og:url keeps the ref, so a click on the shared post still counts as a share visit.
        $shareQuery = http_build_query(array_filter(['category' => $category?->slug, 'town' => $town?->slug, 'ref' => $ref]));
        $share = "{$base}/rankings/{$list}/share/".rawurlencode($supplier->slug).($shareQuery === '' ? '' : "?{$shareQuery}");
        $image = "{$base}/rankings/{$list}/share/".rawurlencode($supplier->slug).'/image.png'.($query === '' ? '' : "?{$query}");
        // A shared link (ref=share-…) lands on the supplier, who records the visit and shows more of the same list;
        // a plain link keeps going to the list.
        $target = $ref === null ? self::listUrl($list, $category, $town)
            : "{$base}/suppliers/".rawurlencode($supplier->slug).'?'.http_build_query(array_filter(['ref' => $ref, 'list' => $list, 'category' => $category?->slug, 'town' => $town?->slug]));
        $heading = "{$supplier->name} is #{$rank} in {$title}";
        $description = SupplierRankingService::period($list).'. '.SupplierRankingService::LISTS[$list]['rules'][0].' Rankings are never paid for.';
        $tags = collect([
            'og:type' => 'website', 'og:site_name' => 'foreventsPh', 'og:title' => $heading, 'og:description' => $description,
            'og:url' => $share, 'og:image' => $image, 'og:image:type' => 'image/png', 'og:image:width' => 1200, 'og:image:height' => 630,
            'og:image:alt' => $heading, 'twitter:card' => 'summary_large_image',
        ])->map(fn ($value, $key) => '<meta property="'.e($key).'" content="'.e((string) $value).'">')->implode("\n    ");
        $html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>'.e($heading).' | foreventsPh</title>'
            .'<meta name="description" content="'.e($description).'">'."\n    {$tags}\n    <script src=\"/share-redirect.js\" defer></script></head>"
            .'<body><p><a href="'.e($target).'">'.e($heading).'</a></p></body></html>';

        return response($html, 200, ['Content-Type' => 'text/html; charset=UTF-8']);
    }

    /** PNG 1200 × 630, or `?size=square` 1080 × 1080; `?download=1` saves it. No session: cacheable like share cards. */
    public function image(Request $request, string $list, string $slug, SupplierRankingService $rankings): HttpResponse
    {
        [$supplier, $rank, $title] = $this->held($request, $list, $slug, $rankings);
        $size = $request->query('size') === 'square' ? 'square' : 'wide';
        $response = response($rankings->image($supplier, $rank, $title, $list, $size), 200, ['Content-Type' => 'image/png'])
            // Short: the rank can change within the hour, and the next request checks it again.
            ->setCache(['public' => true, 'max_age' => 600]);
        if ($request->boolean('download')) {
            $response->headers->set('Content-Disposition', "attachment; filename=\"foreventsph-rank-{$rank}-{$list}.png\"");
        }

        return $response;
    }

    /**
     * Website badge for a rank held now (owner request 2026-12-24): a small dated SVG, or 404 once the rank is gone.
     * The token names the list and scope only; nothing secret. No session: cacheable for an hour.
     */
    public function badge(Request $request, string $token, SupplierRankingService $rankings): HttpResponse
    {
        $parts = json_decode((string) base64_decode(strtr($token, '-_', '+/'), true), true);
        abort_unless(is_array($parts) && count($parts) === 4 && isset(SupplierRankingService::LISTS[$parts[0]]) && is_string($parts[1]), 404);
        [$list, $slug, $categorySlug, $townSlug] = $parts;
        $category = is_string($categorySlug) ? SupplierCategory::query()->active()->where('slug', $categorySlug)->first() ?? abort(404) : null;
        $town = is_string($townSlug) ? SupplierRankingService::town($townSlug) ?? abort(404) : null;
        $supplier = Supplier::query()->where('slug', $slug)->firstOrFail();
        $rank = $rankings->rankOf($supplier, $list, $category, $town) ?? abort(404);

        $what = $category === null ? 'suppliers' : mb_strtolower($category->name).' suppliers';
        $line1 = "#{$rank} ".SupplierRankingService::LISTS[$list]['lead']." {$what}";
        $line2 = implode(' · ', array_filter([$town?->name, LocalDate::now()->format('M Y'), 'foreventsPh']));
        $width = max(220, (int) ceil(max(mb_strlen($line1) * 7.6, mb_strlen($line2) * 6.4)) + 28);
        $label = e("{$line1} · {$line2}");
        $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="'.$width.'" height="52" viewBox="0 0 '.$width.' 52" role="img" aria-label="'.$label.'">'
            .'<title>'.$label.'</title>'
            .'<rect x="0.5" y="0.5" width="'.($width - 1).'" height="51" rx="8" fill="#FFFFFF" stroke="#0F766E"/>'
            .'<text x="14" y="22" font-family="\'Source Sans 3\',Arial,sans-serif" font-size="14" font-weight="700" fill="#20231D">'.e($line1).'</text>'
            .'<text x="14" y="40" font-family="\'Source Sans 3\',Arial,sans-serif" font-size="12" fill="#5B5F57">'.e($line2).'</text>'
            .'</svg>';

        return response($svg, 200, ['Content-Type' => 'image/svg+xml; charset=UTF-8', 'X-Content-Type-Options' => 'nosniff'])
            ->setCache(['public' => true, 'max_age' => 3600]);
    }

    /** The badge token for one held place: base64url JSON of [list, slug, category slug, town slug]. */
    public static function badgeToken(string $list, string $slug, ?string $category, ?string $town): string
    {
        return rtrim(strtr(base64_encode((string) json_encode([$list, $slug, $category, $town])), '+/', '-_'), '=');
    }

    /** `ref` of a shared link when it is one of the known kinds, else null. */
    public static function shareRef(Request $request): ?string
    {
        $ref = $request->query('ref');

        return is_string($ref) && in_array($ref, SupplierActivityController::SHARE_REFS, true) ? $ref : null;
    }

    public static function listUrl(string $list, ?SupplierCategory $category = null, ?Location $town = null): string
    {
        $query = self::query($category, $town);

        return url("/rankings/{$list}").($query === '' ? '' : "?{$query}");
    }

    private static function query(?SupplierCategory $category, ?Location $town): string
    {
        return http_build_query(array_filter(['category' => $category?->slug, 'town' => $town?->slug]));
    }

    /** @return array{?SupplierCategory, ?Location} unknown slugs are 404 */
    private function scope(Request $request): array
    {
        abort_if(is_array($request->query('category')) || is_array($request->query('town')), 404);
        $category = $request->filled('category')
            ? SupplierCategory::query()->active()->where('slug', (string) $request->query('category'))->first() ?? abort(404)
            : null;
        $town = $request->filled('town') ? SupplierRankingService::town((string) $request->query('town')) ?? abort(404) : null;

        return [$category, $town];
    }

    /** @return array{Supplier, int, string, ?SupplierCategory, ?Location} */
    private function held(Request $request, string $list, string $slug, SupplierRankingService $rankings): array
    {
        [$category, $town] = $this->scope($request);
        $supplier = Supplier::query()->where('slug', $slug)->with('logo')->firstOrFail();
        $rank = $rankings->rankOf($supplier, $list, $category, $town);
        if ($rank === null) {
            // No longer public: its cached pictures go too. Not holding this one rank keeps the others.
            if (! Supplier::query()->whereKey($supplier->id)->publiclyEligible()->exists()) {
                Storage::disk('local')->deleteDirectory("share-cards/rankings/{$supplier->ulid}");
            }
            abort(404);
        }

        return [$supplier, $rank, SupplierRankingService::title($list, $category, $town), $category, $town];
    }
}
