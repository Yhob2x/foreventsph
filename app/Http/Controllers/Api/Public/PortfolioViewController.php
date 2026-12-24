<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Models\PortfolioItem;
use App\Support\Analytics\VisitorCounter;
use App\Support\LocalDate;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/**
 * Count a photo view when the photo viewer opens it (WP-2.3): at most one per visitor, per photo,
 * per day. Visitors are a keyed daily hash (user id, or IP for guests); nothing raw is stored. Crawlers,
 * admins and the supplier's own members are not counted. The count feeds the feed's "Most viewed" sort.
 */
class PortfolioViewController extends Controller
{
    public function __invoke(Request $request, PortfolioItem $item): Response
    {
        abort_unless(PortfolioItem::query()->publiclyVisible()->whereKey($item->id)->exists(), 404);
        $user = $request->user('sanctum');
        if (VisitorCounter::isBot($request)
            || ($user && ($user->hasAnyRole(['admin', 'super_admin']) || $item->supplier->members()->whereKey($user->id)->exists()))) {
            return response()->noContent();
        }

        $today = LocalDate::today();
        $hash = VisitorCounter::hash($request, $user, $today);

        DB::transaction(function () use ($item, $hash, $today) {
            $inserted = DB::table('portfolio_views')->insertOrIgnore([
                'portfolio_item_id' => $item->id, 'visitor_hash' => $hash, 'viewed_on' => $today, 'created_at' => now(),
            ]);
            if ($inserted === 1) {
                PortfolioItem::whereKey($item->id)->toBase()->increment('views_count'); // toBase: a visit is not the supplier's own update
                VisitorCounter::incrementDaily($item->supplier_id, 'photo_views', $today); // supplier dashboard (WP-2.8)
            }
        });

        return response()->noContent();
    }
}
