<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\MonthlyRanking;
use App\Models\PortfolioItem;
use App\Services\Rankings\MonthlyRankingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * "Best of the month" for admins: live preview with real counts, exclude or restore a photo, publish and
 * unpublish. Every change is audited by the service.
 */
class MonthlyRankingController extends Controller
{
    public function __construct(private readonly MonthlyRankingService $rankings) {}

    public function show(string $month): JsonResponse
    {
        return $this->state($this->valid($month));
    }

    public function exclude(Request $request, string $month, PortfolioItem $item): JsonResponse
    {
        $this->rankings->exclude($this->valid($month), $item, $request->user(), true);

        return $this->state($month);
    }

    public function restore(Request $request, string $month, PortfolioItem $item): JsonResponse
    {
        $this->rankings->exclude($this->valid($month), $item, $request->user(), false);

        return $this->state($month);
    }

    public function publish(Request $request, string $month): JsonResponse
    {
        $this->rankings->publish($this->valid($month), $request->user());

        return $this->state($month);
    }

    public function unpublish(Request $request, string $month): JsonResponse
    {
        $this->rankings->unpublish($this->valid($month), $request->user());

        return $this->state($month);
    }

    /** Checked here, not by a route pattern, so a bad month still meets the admin checks first. */
    private function valid(string $month): string
    {
        abort_unless(preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $month) === 1, 404);

        return $month;
    }

    private function state(string $month): JsonResponse
    {
        $ranking = MonthlyRanking::query()->where('month', $month)->first();
        $published = $ranking?->published_at !== null;
        $excludedIds = $ranking->excluded_item_ids ?? [];
        $entries = $published ? $this->rankings->frozen($ranking) : $this->rankings->live($month, $excludedIds);
        $excluded = PortfolioItem::query()->whereIn('id', $excludedIds)->with('supplier:id,name')->get();
        $base = rtrim((string) config('app.url'), '/').'/best-of/'.$month;
        $version = $published ? $this->rankings->imageVersion($ranking) : null;

        return response()->json(['data' => [
            'month' => $month,
            'title' => MonthlyRankingService::title($month),
            'label' => MonthlyRankingService::label($month),
            'status' => $published ? 'published' : 'draft',
            'published_at' => $ranking?->published_at?->toIso8601String(),
            'month_ended' => MonthlyRankingService::hasEnded($month),
            'entries' => $entries->map(MonthlyRankingService::present(...))->all(),
            'excluded' => $excluded->map(fn (PortfolioItem $item) => ['id' => $item->ulid, 'caption' => $item->caption, 'supplier' => $item->supplier?->name])->values()->all(),
            'public_url' => $published ? $base : null,
            'image_url' => $published ? "{$base}/image.png?v={$version}" : null,
            'square_image_url' => $published ? "{$base}/image.png?size=square&v={$version}" : null,
        ]]);
    }
}
