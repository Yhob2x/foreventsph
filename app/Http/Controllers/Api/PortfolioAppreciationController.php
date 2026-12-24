<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\PortfolioItem;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/**
 * Appreciate a portfolio photo (WP-2.3). Idempotent; the photo's counter moves only when a row is
 * really inserted or deleted, so double clicks and two tabs count once. Display only, never ranking.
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
            $deleted = DB::table('portfolio_appreciations')
                ->where('user_id', $request->user()->id)->where('portfolio_item_id', $item->id)->delete();
            if ($deleted === 1) {
                PortfolioItem::whereKey($item->id)->where('appreciations_count', '>', 0)->toBase()->decrement('appreciations_count');
            }
        });

        return response()->noContent();
    }
}
