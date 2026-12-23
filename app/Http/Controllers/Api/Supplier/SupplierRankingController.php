<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\InquiryStatus;
use App\Http\Controllers\Controller;
use App\Http\Controllers\RankingController;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Services\Rankings\SupplierRankingService;
use App\Support\LocalDate;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * "Your rankings" on the dashboard (owner request 2026-12-24): the public ranks this business holds now, how each list
 * is counted, and real next actions. Members only. No competitor numbers, no history, no countdowns.
 */
class SupplierRankingController extends Controller
{
    public function __invoke(Supplier $supplier, SupplierRankingService $rankings): JsonResponse
    {
        Gate::authorize('view', $supplier);

        $base = rtrim((string) config('app.url'), '/');
        $places = array_map(function (array $place) use ($supplier, $base) {
            $query = http_build_query($place['query']);
            $share = "{$base}/rankings/{$place['list']}/share/".rawurlencode($supplier->slug);
            $image = "{$share}/image.png".($query === '' ? '' : "?{$query}");
            // ref=share-… lets the public page count visits that came through the supplier's shared links.
            $shareWith = fn (string $ref) => $share.'?'.http_build_query([...$place['query'], 'ref' => $ref]);

            return [
                'list' => $place['list'],
                'rank' => $place['rank'],
                'title' => $place['title'],
                'period' => SupplierRankingService::period($place['list']),
                'url' => "/rankings/{$place['list']}".($query === '' ? '' : "?{$query}"),
                'share_url' => $shareWith('share-rank'),
                'image_url' => $image,
                'square_image_url' => $image.($query === '' ? '?' : '&').'size=square',
                'badge' => [
                    'image_url' => "{$base}/rankings/badge/".RankingController::badgeToken($place['list'], $supplier->slug, $place['query']['category'] ?? null, $place['query']['town'] ?? null).'.svg',
                    'link_url' => $shareWith('share-badge'),
                ],
            ];
        }, $rankings->placesOf($supplier));

        return response()->json(['data' => [
            'places' => $places,
            'lists' => collect(SupplierRankingService::LISTS)->map(fn ($list, $key) => [
                'key' => $key, 'title' => SupplierRankingService::title($key), 'rules' => $list['rules'],
            ])->values()->all(),
            // "Your shared links brought N visits in the last 30 days": the supplier's own count, never public.
            'share_visits_30d' => (int) DB::table('supplier_daily_stats')->where('supplier_id', $supplier->id)
                ->where('stat_date', '>=', LocalDate::now()->subDays(29)->toDateString())->sum('share_visits'),
            'open_inquiries' => SupplierInquiry::query()->where('supplier_id', $supplier->id)
                ->whereIn('status', [InquiryStatus::New, InquiryStatus::Viewed])->count(),
        ]]);
    }
}
