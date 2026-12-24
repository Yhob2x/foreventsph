<?php

namespace App\Http\Controllers;

use App\Models\MonthlyRanking;
use App\Services\Rankings\MonthlyRankingService;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Public "Best of the month" page and its picture. Only published months exist; any other month is 404.
 * The page itself carries the Open Graph tags (the HTML shell renders them), so its address is the share link.
 */
class BestOfMonthController extends Controller
{
    public function page(Request $request, string $month, MonthlyRankingService $rankings): Response
    {
        $ranking = $this->published($month);
        $base = rtrim((string) config('app.url'), '/').'/best-of/'.$month;
        $label = MonthlyRankingService::label($month);

        return Inertia::render('public/best-of-month', [
            'month' => $month,
            'title' => $ranking->title,
            'label' => $label,
            'entries' => $rankings->frozen($ranking)->map(MonthlyRankingService::present(...))->all(),
        ])->withViewData('meta', [
            'title' => "{$ranking->title} — foreventsPh",
            'description' => "The most appreciated event work on foreventsPh during {$label}, ranked by members' appreciations. Rankings are never paid for.",
            // A shared link keeps its ref in og:url, so clicks through to a supplier count as share visits.
            'url' => $base.(($ref = RankingController::shareRef($request)) === null ? '' : "?ref={$ref}"),
            'image' => "{$base}/image.png?v={$rankings->imageVersion($ranking)}",
            'image_width' => 1200,
            'image_height' => 630,
            'image_alt' => "{$ranking->title} on foreventsPh",
        ]);
    }

    /** PNG, 1200 × 630 or `?size=square` 1080 × 1080. No session: cacheable like the share cards. */
    public function image(Request $request, string $month, MonthlyRankingService $rankings): HttpResponse
    {
        $ranking = $this->published($month);
        $size = $request->query('size') === 'square' ? 'square' : 'wide';
        $response = response('', 200, ['Content-Type' => 'image/png'])
            ->setCache(['public' => true, 'max_age' => 3600, 'etag' => $rankings->imageVersion($ranking).$size]);
        if (! $response->isNotModified($request)) {
            $response->setContent($rankings->image($ranking, $size));
        }
        if ($request->boolean('download')) {
            $response->headers->set('Content-Disposition', "attachment; filename=\"foreventsph-best-of-{$month}".($size === 'square' ? '-square' : '').'.png"');
        }

        return $response;
    }

    private function published(string $month): MonthlyRanking
    {
        return MonthlyRanking::query()->where('month', $month)->whereNotNull('published_at')->firstOrFail();
    }
}
