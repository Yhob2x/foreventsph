<?php

namespace App\Http\Controllers\Api\Public;

use App\Enums\PortfolioItemType;
use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\PortfolioItem;
use App\Models\SearchLog;
use App\Models\Supplier;
use App\Services\Discovery\SearchGuide;
use App\Support\Discovery\AttributeFilter;
use App\Support\Discovery\SearchQuery;
use App\Support\Media\ImageSrcset;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * Behance-style discovery feed (ADR-0005, WP-1.15): visible, approved, processed portfolio photos
 * of publicly eligible suppliers. Newest first by default; a visitor may choose Most appreciated or Most viewed (`sort`). Suppliers take turns in all three (owner decision 2026-12-23, O-10). The default order never reads counts.
 */
class PortfolioFeedController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $started = hrtime(true);
        $filters = $request->validate([
            // Comma-separated slugs: the signed-in user's "For you" interests (WP-2.1).
            'categories' => ['sometimes', 'string', 'max:2000'],
            // "More Like This" in the photo viewer leaves out the supplier being viewed (WP-2.2).
            'exclude_supplier' => ['sometimes', 'string', 'max:160'],
            // Home search and Filter panel (WP-2.2b): same rules as GET /suppliers; a photo matches when its supplier does, except `event` (per photo, WP-2.10).
            // `guests` and `attr` too (WP-2.12, §6); `attr` needs `category`.
            ...SupplierDiscoveryController::filterRules(),
            // Visitor-chosen order (owner decision 2026-12-21, Behance's sort menu). The default stays newest first.
            'sort' => ['sometimes', 'string', 'in:newest,appreciated,viewed'],
            // "Best of foreventsPh" (WP-2.4): admin picks only, newest pick first. Never changes the default order.
            'curated' => ['sometimes', 'boolean'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:48'],
            'cursor' => ['sometimes', 'string', 'max:500'],
        ]);
        $parsed = AttributeFilter::parse($filters['attr'] ?? null, $filters['category'] ?? null);
        $filters['attributes'] = $parsed['supplier'];
        $search = trim((string) ($filters['q'] ?? '')) === '' ? null : SearchQuery::resolve($filters['q'], (bool) ($filters['exact'] ?? false));
        $filters['search'] = $search;
        $curated = $request->boolean('curated');
        $sort = $curated ? 'newest' : ($filters['sort'] ?? 'newest');

        // The matching suppliers are found first, once: as a condition on each photo, MySQL repeated the category and
        // place checks for every photo in the feed (about 0.5 s with 14,400 photos).
        // shortcut: the ids go into the query as a list; fine for thousands of suppliers, use a temporary table beyond that.
        $slugs = ! empty($filters['category'])
            ? [$filters['category']]
            : array_slice(array_filter(explode(',', $filters['categories'] ?? '')), 0, 20);
        $supplierIds = Supplier::query()->publiclyEligible()
            ->matchingDiscovery(Arr::only($filters, ['q', 'search', 'category', 'location', 'date', 'availability', 'min_price', 'max_price', 'verified', 'packages', 'guests', 'attributes']))
            ->when(! empty($filters['exclude_supplier']), fn (Builder $q) => $q->where('slug', '!=', $filters['exclude_supplier']))
            ->when($slugs !== [], fn (Builder $q) => $q->whereHas('categories', fn (Builder $c) => $c
                ->whereIn('supplier_categories.slug', $slugs)->where('supplier_categories.is_active', true)))
            ->pluck('suppliers.id');

        $feed = PortfolioItem::query()
            ->publicWork()
            ->whereIntegerInRaw('portfolio_items.supplier_id', $supplierIds)
            // The feed is photos only; video links show on the supplier's Work tab (WP-2.10).
            ->where('item_type', PortfolioItemType::Image)
            // Event filter is per photo (WP-2.10): a photo in a visible album with an event type matches on
            // that type; any other photo falls back to the supplier serving the event type.
            ->when(! empty($filters['event']), function (Builder $q) use ($filters) {
                $event = fn (Builder $e) => $e->where('event_types.slug', $filters['event'])->where('event_types.is_active', true);
                $tagged = fn (Builder $a) => $a->where('visibility', 'visible')->whereNotNull('event_type_id');
                $q->where(fn (Builder $w) => $w
                    ->whereHas('album', fn (Builder $a) => $tagged($a)->whereHas('eventType', $event))
                    ->orWhere(fn (Builder $loose) => $loose->whereDoesntHave('album', $tagged)->whereHas('supplier.eventTypes', $event)));
            })
            // Album tags (WP-2.13, §6): a photo matches when its visible album carries the tag; OR within one
            // detail, AND across details. Narrow only.
            ->when($parsed['album'] !== [], fn (Builder $q) => $q->whereHas('album', function (Builder $a) use ($parsed) {
                $a->where('visibility', 'visible');
                foreach ($parsed['album'] as $optionIds) {
                    $a->whereHas('tagOptions', fn (Builder $o) => $o->whereIn('category_attribute_options.id', $optionIds));
                }
            }))
            ->with([
                'mediaAsset',
                'album' => fn ($q) => $q->where('visibility', 'visible')->with('publicCollaborators') // credits, WP-2.17
                    ->withSum(['items as public_appreciations' => fn ($i) => $i->publicWork()], 'appreciations_count'),
                'supplier' => fn ($q) => $q->with([
                    'logo',
                    'categories' => fn ($c) => $c->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order'),
                ]),
            ])
            ->when($curated, fn (Builder $q) => $q->whereNotNull('curated_at')->orderByDesc('curated_at'))
            ->orderByDesc('id');
        $ordered = $curated ? $feed : $this->takeTurns($feed, ['appreciated' => 'card_appreciations', 'viewed' => 'card_views'][$sort] ?? null);
        try {
            $page = $ordered->cursorPaginate((int) ($filters['per_page'] ?? 24));
        } catch (\UnexpectedValueException|\InvalidArgumentException) { // the second: a cursor someone edited
            throw ValidationException::withMessages(['cursor' => 'This page belongs to another sort order. Start again from the first page.']);
        }

        // Admin search insights (WP-3.5): the first page of a visitor's search or filter only; endless-scroll
        // pages, More Like This and Best of are not searches.
        $about = null;
        if (! isset($filters['cursor']) && ! isset($filters['exclude_supplier']) && ! $curated) {
            $log = SearchLog::record('work', $filters, fn () => $feed->count(), $search, $started);
            $about = $search === null ? null : app(SearchGuide::class)->describe($search, $log, (int) $log?->result_count);
        }

        // Which of these the signed-in visitor appreciated, by photo and by album: one query per page (WP-2.3).
        $user = $request->user('sanctum');
        $mine = $user ? PortfolioItem::query()->publicWork()
            ->whereIn('id', DB::table('portfolio_appreciations')->where('user_id', $user->id)->select('portfolio_item_id'))
            ->where(fn (Builder $q) => $q->whereIn('id', collect($page->items())->pluck('id'))
                ->orWhereIn('portfolio_album_id', collect($page->items())->pluck('album.id')->filter()->unique()))
            ->get(['id', 'portfolio_album_id']) : collect();
        [$appreciated, $appreciatedAlbums] = [$mine->pluck('id')->flip(), $mine->pluck('portfolio_album_id')->filter()->flip()];

        $data = collect($page->items())->map(function (PortfolioItem $item) use ($appreciated, $appreciatedAlbums): ?array {
            $variants = $item->mediaAsset?->variants ?? [];
            $card = $variants['card'] ?? null;
            $large = $variants['large'] ?? $card;
            if (! is_array($card) || ! isset($card['path'])) {
                return null;
            }
            /** @var Supplier $supplier */
            $supplier = $item->supplier;
            $category = $supplier->categories->first();

            return [
                'id' => $item->ulid,
                'caption' => $item->caption,
                'alt_text' => $item->alt_text,
                'image' => [
                    'url' => Storage::disk($card['disk'] ?? 'public')->url($card['path']),
                    'width' => $card['width'] ?? null,
                    'height' => $card['height'] ?? null,
                    'large_url' => Storage::disk($large['disk'] ?? 'public')->url($large['path']),
                    'srcset' => ImageSrcset::from($variants),
                ],
                // Real counts, display only; the default order never reads them (WP-2.3).
                // An album is appreciated as a whole, also from an admin pick (`curated`), which is a single photo.
                'appreciations' => (int) ($item->album ? $item->album->public_appreciations : $item->appreciations_count),
                'views' => (int) ($item->card_views ?? $item->views_count),
                'photos' => (int) ($item->card_photos ?? 1),
                'appreciated' => $item->album ? $appreciatedAlbums->has($item->album->id) : $appreciated->has($item->id),
                'album' => $item->album ? ['id' => $item->album->ulid, 'title' => $item->album->title] : null,
                // Accepted, publicly eligible credits on the photo's album (WP-2.17); display only, never ranking.
                'collaborators' => $item->album ? PublicSupplierResource::collaborators($item->album->publicCollaborators) : [],
                'supplier' => [
                    'slug' => $supplier->slug,
                    'name' => $supplier->name,
                    'logo_url' => $this->logoUrl($supplier),
                    'category' => $category ? ['slug' => $category->slug, 'name' => $category->name] : null,
                ],
            ];
        })->filter()->values();

        return response()->json([
            'data' => $data,
            'meta' => ['next_cursor' => $page->nextCursor()?->encode(), 'per_page' => $page->perPage(), ...($about === null ? [] : ['search' => $about])],
        ]);
    }

    /**
     * Suppliers take turns through the whole feed, so one large upload cannot fill the first screen: first the
     * newest photo of every matching supplier, then everyone's second newest, and so on. Every turn goes round in the
     * same order, the supplier with the newest photo first, so two photos of one supplier are neighbours only when
     * nobody else has photos left. Counted after all filters and visibility rules, never random. The cursor holds
     * every order column, so the next page goes on where this one stopped.
     *
     * With a count column (Most appreciated, Most viewed) a turn is every supplier's next best photo, highest count
     * first (O-10). Photos with a count of 0 come after all others, or the first turn would put them before a
     * well-liked second photo.
     *
     * A visible album is one photo here (owner decision 2026-12-30): its cover, as new as its newest photo, with the
     * counts of all its photos together.
     *
     * @param  Builder<PortfolioItem>  $feed
     * @param  'card_appreciations'|'card_views'|null  $count
     * @return Builder<PortfolioItem>
     */
    private function takeTurns(Builder $feed, ?string $count): Builder
    {
        $works = (clone $feed)->setEagerLoads([])->reorder() // only what the order needs: every visible photo passes through here
            ->select('portfolio_items.id', 'portfolio_items.supplier_id', 'portfolio_items.portfolio_album_id', 'portfolio_items.sort_order', 'portfolio_items.appreciations_count', 'portfolio_items.views_count');

        // One card per visible album; a photo without one is a card of its own.
        $card = 'PARTITION BY albums.id, CASE WHEN albums.id IS NULL THEN works.id END';
        $grouped = DB::query()->fromSub($works, 'works')
            ->leftJoin('portfolio_albums as albums', fn (JoinClause $join) => $join
                ->on('albums.id', '=', 'works.portfolio_album_id')->where('albums.visibility', 'visible')->whereNull('albums.deleted_at'))
            ->select('works.id', 'works.supplier_id')
            // The cover stands for the album, else its first photo, as on the profile.
            ->selectRaw("ROW_NUMBER() OVER ({$card} ORDER BY CASE WHEN albums.cover_portfolio_item_id = works.id THEN 0 ELSE 1 END, works.sort_order, works.id) AS place")
            ->selectRaw("MAX(works.id) OVER ({$card}) AS newest_id")
            ->selectRaw("COUNT(*) OVER ({$card}) AS card_photos")
            ->selectRaw("SUM(works.appreciations_count) OVER ({$card}) AS card_appreciations")
            ->selectRaw("SUM(works.views_count) OVER ({$card}) AS card_views");
        $turns = DB::query()->fromSub($grouped, 'cards')->where('place', 1)
            ->select('cards.*')
            ->selectRaw('ROW_NUMBER() OVER (PARTITION BY supplier_id ORDER BY '.($count ? "{$count} DESC, " : '').'newest_id DESC) AS turn')
            ->selectRaw($count
                ? "CASE WHEN {$count} = 0 THEN 1 ELSE 0 END AS uncounted"
                : 'MAX(newest_id) OVER (PARTITION BY supplier_id) AS supplier_newest_id');

        return PortfolioItem::query()->withoutGlobalScopes()
            ->joinSub($turns, 'turns', 'turns.id', '=', 'portfolio_items.id')
            ->select('portfolio_items.*', 'turns.turn', 'turns.newest_id', 'turns.card_photos', 'turns.card_appreciations', 'turns.card_views', $count ? 'turns.uncounted' : 'turns.supplier_newest_id')
            ->setEagerLoads($feed->getEagerLoads())
            ->when($count,
                fn (Builder $q) => $q->orderBy('uncounted')->orderBy('turn')->orderByDesc($count)->orderByDesc('newest_id'),
                fn (Builder $q) => $q->orderBy('turn')->orderByDesc('supplier_newest_id'));
    }

    private function logoUrl(Supplier $supplier): ?string
    {
        $logo = $supplier->logo;
        $variant = $logo && $logo->visibility?->value === 'public' ? ($logo->variants['card'] ?? $logo->variants['large'] ?? null) : null;

        return is_array($variant) && isset($variant['path']) ? Storage::disk($variant['disk'] ?? 'public')->url($variant['path']) : null;
    }
}
