<?php

namespace App\Http\Controllers;

use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Services\Rankings\SupplierRankingService;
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
        $lists = collect(SupplierRankingService::LISTS)->map(fn ($list, $key) => [
            'key' => $key, 'title' => SupplierRankingService::title($key), 'rules' => $list['rules'],
        ])->values()->all();

        return Inertia::render('public/rankings', ['lists' => $lists, ...$rankings->hub(), 'minimum' => SupplierRankingService::MIN_ELIGIBLE])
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
        $share = "{$base}/rankings/{$list}/share/".rawurlencode($supplier->slug).($query === '' ? '' : "?{$query}");
        $image = "{$base}/rankings/{$list}/share/".rawurlencode($supplier->slug).'/image.png'.($query === '' ? '' : "?{$query}");
        $target = self::listUrl($list, $category, $town);
        $heading = "{$supplier->name} is #{$rank} in {$title}";
        $description = SupplierRankingService::period($list).'. '.SupplierRankingService::LISTS[$list]['rules'][0].' Rankings are never paid for.';
        $tags = collect([
            'og:type' => 'website', 'og:site_name' => 'foreventsPh', 'og:title' => $heading, 'og:description' => $description,
            'og:url' => $share, 'og:image' => $image, 'og:image:type' => 'image/png', 'og:image:width' => 1200, 'og:image:height' => 630,
            'og:image:alt' => $heading, 'twitter:card' => 'summary_large_image',
        ])->map(fn ($value, $key) => '<meta property="'.e($key).'" content="'.e((string) $value).'">')->implode("\n    ");
        $js = json_encode($target, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES);
        $html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>'.e($heading).' | foreventsPh</title>'
            .'<meta name="description" content="'.e($description).'">'."\n    {$tags}\n    <script>location.replace({$js})</script></head>"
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
            // Not held (or no longer public): its cached pictures go too.
            Storage::disk('local')->deleteDirectory("share-cards/rankings/{$supplier->ulid}");
            abort(404);
        }

        return [$supplier, $rank, SupplierRankingService::title($list, $category, $town), $category, $town];
    }
}
