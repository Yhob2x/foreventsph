<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\MonthlyRanking;
use App\Models\PortfolioItem;
use App\Services\Rankings\MonthlyRankingService;
use App\Services\Rankings\SupplierRankingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * "Best of the month" for admins: live preview with real counts, exclude or restore a photo, publish and
 * unpublish. Every change is audited by the service, and the suppliers it affects are told (BR-316).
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
        $this->rankings->exclude($this->valid($month), $item, $request->user(), true, $this->reason($request));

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
        $this->rankings->unpublish($this->valid($month), $request->user(), $this->reason($request));

        return $this->state($month);
    }

    /**
     * Monthly recap kit (owner request 2026-12-24): the published month's pictures and the current #1 of each ranking
     * list, with a ready caption of real names and links. Nothing is posted; an admin copies and downloads.
     */
    public function recap(string $month, SupplierRankingService $suppliers): JsonResponse
    {
        $ranking = MonthlyRanking::query()->where('month', $this->valid($month))->whereNotNull('published_at')->first();
        $root = rtrim((string) config('app.url'), '/');
        $bestOf = null;
        if ($ranking !== null) {
            $base = "{$root}/best-of/{$month}";
            $version = $this->rankings->imageVersion($ranking);
            $bestOf = [
                'title' => $ranking->title,
                'share_url' => "{$base}?ref=share-bestof",
                'image_url' => "{$base}/image.png?v={$version}",
                'square_image_url' => "{$base}/image.png?size=square&v={$version}",
                'entries' => $this->rankings->frozen($ranking)->map(fn (array $entry) => [
                    'rank' => $entry['rank'], 'name' => $entry['item']->supplier->name, 'url' => "{$root}/suppliers/".rawurlencode($entry['item']->supplier->slug),
                ])->values()->all(),
            ];
        }

        $leaders = [];
        foreach (array_keys(SupplierRankingService::LISTS) as $list) {
            $first = $suppliers->list($list)['entries'][0] ?? null;
            if ($first === null) {
                continue;
            }
            $share = "{$root}/rankings/{$list}/share/".rawurlencode($first['slug']);
            $leaders[] = [
                'list' => $list, 'title' => SupplierRankingService::title($list), 'period' => SupplierRankingService::period($list),
                'name' => $first['name'], 'share_url' => "{$share}?ref=share-rank",
                'image_url' => "{$share}/image.png", 'square_image_url' => "{$share}/image.png?size=square",
            ];
        }

        $lines = [];
        if ($bestOf !== null) {
            $lines[] = "{$bestOf['title']} on foreventsPh";
            $lines[] = 'Ranked by appreciations from foreventsPh members. Rankings are never paid for.';
            $lines[] = '';
            // A supplier can hold two places; the caption names each business once, at its best rank.
            foreach (collect($bestOf['entries'])->unique('url')->take(5) as $entry) {
                $lines[] = "#{$entry['rank']} {$entry['name']}: {$entry['url']}";
            }
            $lines[] = '';
            $lines[] = "See the full list: {$bestOf['share_url']}";
        }
        if ($leaders !== []) {
            if ($lines !== []) {
                $lines[] = '';
            }
            $lines[] = 'Top of the foreventsPh rankings now (never paid for):';
            foreach ($leaders as $leader) {
                $lines[] = "{$leader['title']}: {$leader['name']} ({$leader['period']}) {$leader['share_url']}";
            }
        }

        return response()->json(['data' => [
            'month' => $month,
            'best_of' => $bestOf,
            'leaders' => $leaders,
            'caption' => trim(implode("\n", $lines)),
        ]]);
    }

    /** Suppliers read this reason. */
    private function reason(Request $request): string
    {
        return $request->validate(['reason' => ['required', 'string', 'min:5', 'max:500']])['reason'];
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
            // The link to post: its ref counts clicks through to a supplier as share visits.
            'share_url' => $published ? "{$base}?ref=share-bestof" : null,
            'image_url' => $published ? "{$base}/image.png?v={$version}" : null,
            'square_image_url' => $published ? "{$base}/image.png?size=square&v={$version}" : null,
        ]]);
    }
}
