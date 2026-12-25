<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Models\FeaturedPlacement;
use App\Models\SearchLog;
use App\Models\Supplier;
use App\Support\Analytics\VisitorCounter;
use App\Support\LocalDate;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Count a public profile view or a Messenger open for the supplier dashboard (WP-2.8, BR-270,
 * BR-272): at most one per visitor, per supplier, per kind, per day, using the same keyed daily
 * visitor hash as photo views. Members of the supplier, platform admins and detectable bots are
 * not counted. Profile views that did not come from a paid place feed views_30d: the "Most viewed"
 * search sort and rankings list.
 * Share visits (`?ref=share-…`) are counted the same way, as kind `share`.
 */
class SupplierActivityController extends Controller
{
    public const SHARE_REFS = ['share-rank', 'share-bestof', 'share-profile', 'share-badge'];

    public function view(Request $request, Supplier $supplier): Response
    {
        // `ref=featured`: opened from a paid place. Counted for the supplier like any view, left out of rankings (BR-251).
        // `search`: the search whose results led here (WP-9.8), counted for search insights only.
        // `place`: which paid place, so its business can be told how many views came from it (WP-4.9).
        $data = $request->validate(['ref' => ['sometimes', Rule::in(['featured'])], 'place' => ['sometimes', 'string', 'max:26'], 'search' => ['sometimes', 'string', 'max:26']]);

        return $this->record($request, $supplier, 'view', 'profile_views', isset($data['ref']), $data['search'] ?? null, $data['place'] ?? null);
    }

    public function contact(Request $request, Supplier $supplier): Response
    {
        return $this->record($request, $supplier, 'contact', 'contact_clicks');
    }

    /** A visit that came through a shared link (`ref=share-rank|bestof|profile|badge`); owner request 2026-12-24. */
    public function share(Request $request, Supplier $supplier): Response
    {
        $request->validate(['ref' => ['required', 'string', Rule::in(self::SHARE_REFS)]]);

        return $this->record($request, $supplier, 'share', 'share_visits');
    }

    private function record(Request $request, Supplier $supplier, string $kind, string $column, bool $featured = false, ?string $search = null, ?string $place = null): Response
    {
        abort_unless(Supplier::query()->publiclyEligible()->whereKey($supplier->id)->exists(), 404);
        $user = $request->user('sanctum');
        if (VisitorCounter::isBot($request)
            || ($user && ($user->hasAnyRole(['admin', 'super_admin']) || $supplier->members()->whereKey($user->id)->exists()))) {
            return response()->noContent();
        }

        SearchLog::credit($search, 'profile_clicks');
        $today = LocalDate::today();
        $hash = VisitorCounter::hash($request, $user, $today);

        DB::transaction(function () use ($supplier, $kind, $column, $featured, $place, $hash, $today) {
            $inserted = DB::table('supplier_profile_views')->insertOrIgnore([
                'supplier_id' => $supplier->id, 'kind' => $kind, 'visitor_hash' => $hash, 'viewed_on' => $today, 'created_at' => now(),
            ]);
            if ($inserted === 1) {
                VisitorCounter::incrementDaily($supplier->id, $column, $today);
                if ($featured) {
                    VisitorCounter::incrementDaily($supplier->id, 'featured_views', $today);
                    FeaturedPlacement::query()->where('ulid', $place)->where('supplier_id', $supplier->id)->liveAt(now())->toBase()->increment('profile_views');
                }
            }
        });

        return response()->noContent();
    }
}
