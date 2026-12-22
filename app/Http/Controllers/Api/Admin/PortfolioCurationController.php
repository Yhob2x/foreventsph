<?php

namespace App\Http\Controllers\Api\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\PortfolioItem;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * "Best of foreventsPh" picks (WP-2.4). Idempotent pin and unpin; only a change is audited.
 * Picks are editorial, never sold, and never change the default feed order or ranking.
 */
class PortfolioCurationController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function store(Request $request, PortfolioItem $item): JsonResponse
    {
        if (! PortfolioItem::query()->publiclyVisible()->whereKey($item->id)->exists()) {
            throw new ApiException(422, 'PHOTO_NOT_PUBLIC', 'Only photos that are publicly visible can be picked for Best of foreventsPh.');
        }
        if ($item->curated_at === null) {
            $item->forceFill(['curated_at' => now(), 'curated_by_user_id' => $request->user()->id])->save();
            $this->audit->record('portfolio.curated', $request->user(), $item, changes: ['supplier_id' => $item->supplier_id]);
        }

        return $this->state($item);
    }

    public function destroy(Request $request, PortfolioItem $item): JsonResponse
    {
        if ($item->curated_at !== null) {
            $item->forceFill(['curated_at' => null, 'curated_by_user_id' => null])->save();
            $this->audit->record('portfolio.uncurated', $request->user(), $item, changes: ['supplier_id' => $item->supplier_id]);
        }

        return $this->state($item);
    }

    private function state(PortfolioItem $item): JsonResponse
    {
        return response()->json(['data' => ['id' => $item->ulid, 'curated' => $item->curated_at !== null, 'curated_at' => $item->curated_at?->toIso8601String()]]);
    }
}
