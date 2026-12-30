<?php

namespace App\Services\Rankings;

use App\Enums\PortfolioItemType;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Models\MonthlyRanking;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use App\Support\Media\DrivePhotos;
use App\Support\ShareCards\MonthlyRankingCard;
use Carbon\CarbonImmutable;
use GdImage;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * "Best of the month" (owner request 2026-12-24): public photos ranked by the appreciations foreventsPh members
 * gave them during one Asia/Manila calendar month. Real counts only; never sold, and nothing here feeds search
 * or the feed order. Publishing freezes the lists (overall and per category); a month can be published only after it has ended.
 */
class MonthlyRankingService
{
    public const SIZE = 10;

    /** At most this many works per supplier, so one supplier cannot fill the list. */
    public const PER_SUPPLIER = 2;

    /** Places in a category's list, one per supplier. A category with fewer suppliers has no list: first of one says nothing. */
    public const CATEGORY_SIZE = 3;

    public function __construct(private readonly AuditLogger $audit, private readonly MonthlyRankingCard $card) {}

    /** @return array{CarbonImmutable, CarbonImmutable} UTC start (inclusive) and end (exclusive) of the Manila month */
    public static function bounds(string $month): array
    {
        $start = CarbonImmutable::createFromFormat('!Y-m', $month, LocalDate::TIMEZONE);

        return [$start->utc(), $start->addMonth()->utc()];
    }

    public static function label(string $month): string
    {
        return CarbonImmutable::createFromFormat('!Y-m', $month, LocalDate::TIMEZONE)->format('F Y');
    }

    public static function title(string $month): string
    {
        return 'Best of '.self::label($month);
    }

    public static function hasEnded(string $month): bool
    {
        return self::bounds($month)[1]->lessThanOrEqualTo(now());
    }

    /** The last month whose ranking may be published, YYYY-MM. */
    public static function previousMonth(): string
    {
        return LocalDate::now()->startOfMonth()->subMonth()->format('Y-m');
    }

    /**
     * The ranking as it stands now, overall and per category: rank, the photo and its appreciations in the month. Ties
     * go to the photo whose last appreciation in the month came first, then the older photo. A supplier counts in one
     * category, the one shown next to its name. A category with too few suppliers has no list (O-10).
     *
     * @param  list<int>  $excluded  portfolio item ids
     * @return array{entries: Collection<int, array{rank: int, item: PortfolioItem, appreciations: int}>, categories: Collection<int, array{category: SupplierCategory, entries: Collection<int, array{rank: int, item: PortfolioItem, appreciations: int}>}>}
     */
    public function live(string $month, array $excluded = []): array
    {
        [$start, $end] = self::bounds($month);
        $counts = $this->countedAppreciations($start, $end);
        // shortcut: ranks every appreciated photo of the month in PHP; fine at Negros scale, move the per-supplier cap into SQL if months reach many thousands.
        $items = $this->withDisplay(PortfolioItem::query())
            ->publiclyVisible()
            ->where('item_type', PortfolioItemType::Image)
            ->whereRelation('supplier', 'rankings_excluded_at', null)
            ->whereIntegerInRaw('portfolio_items.id', array_keys($counts))
            ->whereNotIn('portfolio_items.id', $excluded)
            ->get()
            ->each(fn (PortfolioItem $item) => $item->month_appreciations = $counts[$item->id]['count'])
            ->sortBy(fn (PortfolioItem $item) => [-$counts[$item->id]['count'], $counts[$item->id]['last_at'], $item->id])
            ->values();

        return [
            'entries' => $this->places($items, self::PER_SUPPLIER, self::SIZE),
            'categories' => $this->inCategoryOrder($items
                ->groupBy(fn (PortfolioItem $item) => $item->supplier->categories->first()->id ?? 0)->forget(0)
                // One place per supplier, so a full list is also proof of enough suppliers.
                ->map(fn (Collection $group) => ['category' => $group->first()->supplier->categories->first(), 'entries' => $this->places($group, 1, self::CATEGORY_SIZE)])
                ->filter(fn (array $list) => $list['entries']->count() === self::CATEGORY_SIZE)),
        ];
    }

    /**
     * Appreciations of the month that decide a public list, per photo. The same fairness as the supplier ranking:
     * active accounts with a verified email, at least 7 days old at the time, and never the business's own team or public email.
     *
     * @return array<int, array{count: int, last_at: string}>
     */
    private function countedAppreciations(CarbonImmutable $start, CarbonImmutable $end): array
    {
        $rows = DB::table('portfolio_appreciations as act')
            ->join('users as u', 'u.id', '=', 'act.user_id')
            ->join('portfolio_items as i', 'i.id', '=', 'act.portfolio_item_id')
            ->join('suppliers as s', 's.id', '=', 'i.supplier_id')
            ->where('act.created_at', '>=', $start)->where('act.created_at', '<', $end)
            ->tap(SupplierRankingService::fairAccounts(...))
            ->orderBy('act.created_at')
            ->get(['act.portfolio_item_id', 'act.created_at', 'u.created_at as account_created_at']);

        $counts = [];
        foreach ($rows as $row) {
            if (SupplierRankingService::accountWasOldEnough($row)) {
                $counts[$row->portfolio_item_id] = ['count' => ($counts[$row->portfolio_item_id]['count'] ?? 0) + 1, 'last_at' => $row->created_at];
            }
        }

        return $counts;
    }

    /**
     * @param  Collection<int, PortfolioItem>  $ranked
     * @return Collection<int, array{rank: int, item: PortfolioItem, appreciations: int}>
     */
    private function places(Collection $ranked, int $perSupplier, int $size): Collection
    {
        $held = [];

        return $ranked
            ->filter(function (PortfolioItem $item) use (&$held, $perSupplier) {
                $held[$item->supplier_id] = ($held[$item->supplier_id] ?? 0) + 1;

                return $held[$item->supplier_id] <= $perSupplier;
            })
            ->take($size)
            ->values()
            ->map(fn (PortfolioItem $item, int $i) => ['rank' => $i + 1, 'item' => $item, 'appreciations' => (int) $item->month_appreciations]);
    }

    private function inCategoryOrder(Collection $lists): Collection
    {
        return $lists->sortBy([fn (array $a, array $b) => [$a['category']->sort_order, $a['category']->name] <=> [$b['category']->sort_order, $b['category']->name]])->values();
    }

    /**
     * A published month's frozen lists. A photo taken down or a supplier no longer public since then is left out;
     * the others keep their rank. A category that is no longer active has no list.
     *
     * @return array{entries: Collection<int, array{rank: int, item: PortfolioItem, appreciations: int}>, categories: Collection<int, array{category: SupplierCategory, entries: Collection<int, array{rank: int, item: PortfolioItem, appreciations: int}>}>}
     */
    public function frozen(MonthlyRanking $ranking): array
    {
        $items = $this->withDisplay(PortfolioItem::query())->publiclyVisible()
            ->whereIn('id', $ranking->entries()->select('portfolio_item_id'))->get()->keyBy('id');

        [$overall, $byCategory] = $ranking->entries()->orderBy('rank')->get()
            ->filter(fn ($entry) => $items->has($entry->portfolio_item_id))
            ->partition(fn ($entry) => $entry->supplier_category_id === null);
        $places = fn (Collection $entries) => $entries
            ->map(fn ($entry) => ['rank' => $entry->rank, 'item' => $items[$entry->portfolio_item_id], 'appreciations' => $entry->appreciations_in_month])
            ->values();
        $categories = SupplierCategory::query()->where('is_active', true)->whereIn('id', $byCategory->pluck('supplier_category_id'))->get()->keyBy('id');

        return [
            'entries' => $places($overall),
            'categories' => $this->inCategoryOrder($byCategory->groupBy('supplier_category_id')->intersectByKeys($categories)
                ->map(fn (Collection $entries, int $id) => ['category' => $categories[$id], 'entries' => $places($entries)])),
        ];
    }

    /** @return array{entries: list<array<string, mixed>>, categories: list<array<string, mixed>>} both kinds of list as pages show them */
    public static function presentLists(array $lists): array
    {
        return [
            'entries' => $lists['entries']->map(self::present(...))->all(),
            'categories' => $lists['categories']->map(fn (array $list) => [
                'slug' => $list['category']->slug,
                'name' => $list['category']->name,
                'entries' => $list['entries']->map(self::present(...))->all(),
            ])->all(),
        ];
    }

    /** @return array<string, mixed> what pages show for one place; only public fields */
    public static function present(array $entry): array
    {
        /** @var PortfolioItem $item */
        $item = $entry['item'];
        $card = ($item->mediaAsset?->variants ?? [])['card'] ?? [];
        $category = $item->supplier->categories->first();

        return [
            'rank' => $entry['rank'],
            'id' => $item->ulid,
            'caption' => $item->caption,
            'alt_text' => $item->alt_text,
            'image' => [
                'url' => isset($card['path']) ? Storage::disk($card['disk'] ?? 'public')->url($card['path']) : null,
                'width' => $card['width'] ?? null,
                'height' => $card['height'] ?? null,
            ],
            'appreciations' => $entry['appreciations'],
            'supplier' => [
                'slug' => $item->supplier->slug,
                'name' => $item->supplier->name,
                'category' => $category?->name,
            ],
        ];
    }

    /** Leaves a photo out (with a reason its supplier reads) or counts it again. The supplier is told of both. */
    public function exclude(string $month, PortfolioItem $item, User $admin, bool $excluded, ?string $reason = null): MonthlyRanking
    {
        return DB::transaction(function () use ($month, $item, $admin, $excluded, $reason) {
            $ranking = $this->lockedRanking($month);
            $this->assertDraft($ranking);
            $ids = collect($ranking->excluded_item_ids ?? []);
            if ($ids->contains($item->id) !== $excluded) {
                $ranking->excluded_item_ids = ($excluded ? $ids->push($item->id) : $ids->reject(fn ($id) => $id === $item->id))->values()->all();
                $ranking->save();
                $this->audit->record($excluded ? 'ranking.excluded' : 'ranking.restored', $admin, $ranking, $reason,
                    ['month' => $month, 'portfolio_item_id' => $item->id, 'supplier_id' => $item->supplier_id]);
                $photo = $item->caption ? "Your photo “{$item->caption}”" : 'One of your photos';
                $excluded
                    ? $this->tell($item->supplier_id, 'ranking.photo_left_out', "A photo was left out of {$ranking->title}", "{$photo} does not count for this list. Reason: {$reason}")
                    : $this->tell($item->supplier_id, 'ranking.photo_restored', "A photo counts again for {$ranking->title}", "{$photo} can appear in this list again.");
            }

            return $ranking;
        });
    }

    public function publish(string $month, User $admin): MonthlyRanking
    {
        if (! self::hasEnded($month)) {
            throw new ApiException(422, 'MONTH_NOT_ENDED', 'A month can be published only after it has ended.');
        }

        return DB::transaction(function () use ($month, $admin) {
            $ranking = $this->lockedRanking($month);
            if ($ranking->published_at !== null) {
                return $ranking;
            }
            ['entries' => $entries, 'categories' => $categories] = $this->live($month, $ranking->excluded_item_ids ?? []);
            if ($entries->isEmpty()) {
                throw new ApiException(422, 'RANKING_EMPTY', 'No public work was appreciated in this month, so there is nothing to publish.');
            }

            $ranking->entries()->delete();
            $row = fn (array $entry, ?int $categoryId = null) => [
                'portfolio_item_id' => $entry['item']->id,
                'supplier_id' => $entry['item']->supplier_id,
                'supplier_category_id' => $categoryId,
                'rank' => $entry['rank'],
                'appreciations_in_month' => $entry['appreciations'],
            ];
            $ranking->entries()->createMany([
                ...$entries->map(fn (array $entry) => $row($entry)),
                ...$categories->flatMap(fn (array $list) => $list['entries']->map(fn (array $entry) => $row($entry, $list['category']->id))),
            ]);
            $ranking->forceFill(['published_at' => now(), 'published_by_user_id' => $admin->id])->save();
            $this->audit->record('ranking.published', $admin, $ranking, changes: ['month' => $month, 'entries' => $entries->count(), 'categories' => $categories->pluck('category.slug')->all()]);
            $this->notify($ranking, $entries, $categories);

            return $ranking;
        });
    }

    /** Takes a published month down, and tells every supplier on the list why. */
    public function unpublish(string $month, User $admin, string $reason): ?MonthlyRanking
    {
        return DB::transaction(function () use ($month, $admin, $reason) {
            $ranking = MonthlyRanking::query()->where('month', $month)->lockForUpdate()->first();
            if ($ranking?->published_at !== null) {
                $ranking->forceFill(['published_at' => null])->save();
                $this->audit->record('ranking.unpublished', $admin, $ranking, $reason, ['month' => $month]);
                foreach ($ranking->entries()->distinct()->pluck('supplier_id') as $supplierId) {
                    $this->tell($supplierId, 'ranking.taken_down', "{$ranking->title} was taken down", "Your work was on this list. You will be told if it is published again. Reason: {$reason}");
                }
            }

            return $ranking;
        });
    }

    /** The PNG for a published month: 'wide' 1200 × 630 (link previews) or 'square' 1080 × 1080 (feed posts). Cached per content. */
    public function image(MonthlyRanking $ranking, string $size): string
    {
        $top = $this->frozen($ranking)['entries']->take(4);
        $key = md5(json_encode([MonthlyRankingCard::VERSION, $size, $ranking->title, $top->map(fn ($e) => [$e['rank'], $e['item']->id, $e['item']->supplier->name])]));
        $disk = Storage::disk('local');
        $path = "share-cards/best-of/{$ranking->month}/{$key}.png";
        if ($disk->exists($path)) {
            return (string) $disk->get($path);
        }

        $places = $top->map(fn (array $entry) => ['rank' => $entry['rank'], 'name' => $entry['item']->supplier->name, 'photo' => $this->open($entry['item'])])->all();
        $bytes = $this->card->render($ranking->title, $places, $size);
        // A photo file missing right now must not leave a card without it in the cache.
        if (collect($places)->every(fn (array $place) => $place['photo'] !== null)) {
            $temporary = $path.'.'.Str::random(8);
            if ($disk->put($temporary, $bytes)) {
                $disk->move($temporary, $path);
            }
        }

        return $bytes;
    }

    /** Short content version for image addresses, so link previews never keep an old picture. */
    public function imageVersion(MonthlyRanking $ranking): string
    {
        return substr(md5(MonthlyRankingCard::VERSION.'|'.$ranking->published_at?->toIso8601String()), 0, 12);
    }

    /**
     * Tells each ranked supplier's active members their best rank, and their place in their category. `notified_supplier_ids` holds the suppliers last told
     * they are on the list, so one that lost its place in a corrected list is told too (O-06).
     */
    private function notify(MonthlyRanking $ranking, Collection $entries, Collection $categories): void
    {
        $notified = collect($ranking->notified_supplier_ids ?? []);
        $link = '/best-of/'.$ranking->month;
        $overall = $entries->groupBy(fn (array $entry) => $entry['item']->supplier_id)->map(fn (Collection $places) => $places->min('rank'));
        $inCategory = $categories->flatMap(fn (array $list) => $list['entries']->map(fn (array $entry) => [$entry['item']->supplier_id, "#{$entry['rank']} in {$list['category']->name}"]))
            ->mapWithKeys(fn (array $place) => [$place[0] => $place[1]]);
        $listed = $overall->keys()->merge($inCategory->keys())->unique();
        foreach ($listed as $supplierId) {
            $rank = $overall->get($supplierId);
            $category = $inCategory->get($supplierId);
            $members = Supplier::query()->find($supplierId)?->members()->wherePivotNotNull('accepted_at')->where('users.status', UserStatus::Active)->get() ?? collect();
            Notification::send($members, new InAppNotice('ranking.best_of_month', $rank ? "Your work is #{$rank} in {$ranking->title}" : "Your work is {$category}, {$ranking->title}",
                ($notified->contains($supplierId) ? 'The list is published again. ' : '').($rank && $category ? "Also {$category}. " : '').'Ranked by appreciations from foreventsPh members. Share the list with your clients.', $link));
        }
        foreach ($notified->diff($listed) as $supplierId) {
            $this->tell($supplierId, 'ranking.place_lost', "Your work is no longer in {$ranking->title}", 'The corrected list is published without it.');
        }
        $ranking->forceFill(['notified_supplier_ids' => $listed->values()->all()])->save();
    }

    private function tell(int $supplierId, string $type, string $title, string $body): void
    {
        $supplier = Supplier::query()->find($supplierId); // null once the business is deleted
        if ($supplier !== null) {
            InAppNotice::toSupplier($supplier, $type, $title, $body, 'portfolio');
        }
    }

    private function lockedRanking(string $month): MonthlyRanking
    {
        MonthlyRanking::query()->firstOrCreate(['month' => $month], ['title' => self::title($month)]);

        return MonthlyRanking::query()->where('month', $month)->lockForUpdate()->firstOrFail();
    }

    private function assertDraft(MonthlyRanking $ranking): void
    {
        if ($ranking->published_at !== null) {
            throw new ApiException(409, 'RANKING_PUBLISHED', 'Unpublish this month before changing its list.');
        }
    }

    /** @param Builder<PortfolioItem> $query */
    private function withDisplay(Builder $query): Builder
    {
        return $query->with(['mediaAsset', 'supplier.categories' => fn ($c) => $c->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order')]);
    }

    private function open(PortfolioItem $item): ?GdImage
    {
        $variants = $item->mediaAsset?->variants ?? [];
        $variant = $variants['card'] ?? $variants['large'] ?? null;
        $bytes = app(DrivePhotos::class)->read($variant['path'] ?? null, $variant['disk'] ?? 'public');
        $image = $bytes === null ? false : @imagecreatefromstring($bytes);

        return $image === false ? null : $image;
    }
}
