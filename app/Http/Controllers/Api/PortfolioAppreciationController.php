<?php

namespace App\Http\Controllers\Api;

use App\Enums\AlbumVisibility;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Appreciate a portfolio photo (WP-2.3). Idempotent; the photo's counter moves only when a row is
 * really inserted or deleted, so double clicks and two tabs count once. Display only, never ranking.
 * A visible album is appreciated as a whole, once per person, whichever photo is pressed (owner 2026-12-30).
 */
class PortfolioAppreciationController extends Controller
{
    public function update(Request $request, PortfolioItem $item): Response
    {
        abort_unless(PortfolioItem::query()->publiclyVisible()->whereKey($item->id)->exists(), 404);
        $user = $request->user();
        if ($item->supplier->members()->whereKey($user->id)->exists()) {
            throw new ApiException(422, 'OWN_BUSINESS', 'You cannot appreciate your own work.');
        }

        DB::transaction(function () use ($item, $user) {
            $album = $this->lockAlbum($item);
            if ($album !== null) {
                $public = $album->items()->publicWork()->select('id');
                if (DB::table('portfolio_appreciations')->where('user_id', $user->id)->whereIn('portfolio_item_id', $public)->exists()) {
                    return;
                }
                $this->takeBack($user->id, $album->items()->pluck('id')); // left on a photo that is hidden now
                // Kept on the photo that stands for the album, so the monthly Best of counts the album as one work.
                $item = $album->publicPhotos()->find($album->cover_portfolio_item_id) ?? $album->publicPhotos()->first() ?? $item;
            }
            $inserted = DB::table('portfolio_appreciations')->insertOrIgnore([
                'user_id' => $user->id, 'portfolio_item_id' => $item->id, 'created_at' => now(), 'updated_at' => now(),
            ]);
            if ($inserted === 1) {
                PortfolioItem::whereKey($item->id)->toBase()->increment('appreciations_count'); // toBase: not the supplier's own update
            }
        });

        return response()->noContent();
    }

    public function destroy(Request $request, PortfolioItem $item): Response
    {
        DB::transaction(function () use ($request, $item) {
            $this->takeBack($request->user()->id, $this->lockAlbum($item)?->items()->pluck('id') ?? collect([$item->id]));
        });

        return response()->noContent();
    }

    /** The visible album this photo belongs to, locked so that two tabs cannot count one person twice. */
    private function lockAlbum(PortfolioItem $item): ?PortfolioAlbum
    {
        return $item->album()->where('visibility', AlbumVisibility::Visible)->lockForUpdate()->first();
    }

    /** @param Collection<int, int> $photoIds */
    private function takeBack(int $userId, Collection $photoIds): void
    {
        $mine = DB::table('portfolio_appreciations')->where('user_id', $userId)->whereIn('portfolio_item_id', $photoIds)->lockForUpdate()->pluck('portfolio_item_id');
        DB::table('portfolio_appreciations')->where('user_id', $userId)->whereIn('portfolio_item_id', $mine)->delete();
        PortfolioItem::whereIn('id', $mine)->where('appreciations_count', '>', 0)->toBase()->decrement('appreciations_count');
    }
}
