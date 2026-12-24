<?php

namespace App\Services\Rankings;

use App\Enums\PortfolioItemType;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Models\MonthlyRanking;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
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
 * or the feed order. Publishing freezes the list; a month can be published only after it has ended.
 */
class MonthlyRankingService
{
    public const SIZE = 10;

    /** At most this many works per supplier, so one supplier cannot fill the list. */
    public const PER_SUPPLIER = 2;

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
     * The ranking as it stands now: rank, the photo and its appreciations in the month. Ties go to the photo whose
     * last appreciation in the month came first, then the older photo.
     *
     * @param  list<int>  $excluded  portfolio item ids
     * @return Collection<int, array{rank: int, item: PortfolioItem, appreciations: int}>
     */
    public function live(string $month, array $excluded = []): Collection
    {
        [$start, $end] = self::bounds($month);
        // Only active accounts count: suspended ones and accounts waiting for deletion do not decide a public ranking.
        $counts = DB::table('portfolio_appreciations')
            ->join('users', 'users.id', '=', 'portfolio_appreciations.user_id')
            ->where('users.status', UserStatus::Active->value)->whereNull('users.deletion_requested_at')
            ->where('portfolio_appreciations.created_at', '>=', $start)->where('portfolio_appreciations.created_at', '<', $end)
            ->groupBy('portfolio_appreciations.portfolio_item_id')
            ->selectRaw('portfolio_appreciations.portfolio_item_id, count(*) as month_appreciations, max(portfolio_appreciations.created_at) as month_last_at');

        // shortcut: ranks every appreciated photo of the month in PHP; fine at Negros scale, move the per-supplier cap into SQL if months reach many thousands.
        $items = $this->withDisplay(PortfolioItem::query())
            ->publiclyVisible()
            ->where('item_type', PortfolioItemType::Image)
            ->joinSub($counts, 'month_counts', 'month_counts.portfolio_item_id', '=', 'portfolio_items.id')
            ->whereNotIn('portfolio_items.id', $excluded)
            ->select('portfolio_items.*', 'month_counts.month_appreciations', 'month_counts.month_last_at')
            ->orderByDesc('month_counts.month_appreciations')
            ->orderBy('month_counts.month_last_at')
            ->orderBy('portfolio_items.id')
            ->get();

        $perSupplier = [];

        return $items
            ->filter(function (PortfolioItem $item) use (&$perSupplier) {
                $perSupplier[$item->supplier_id] = ($perSupplier[$item->supplier_id] ?? 0) + 1;

                return $perSupplier[$item->supplier_id] <= self::PER_SUPPLIER;
            })
            ->take(self::SIZE)
            ->values()
            ->map(fn (PortfolioItem $item, int $i) => ['rank' => $i + 1, 'item' => $item, 'appreciations' => (int) $item->month_appreciations]);
    }

    /**
     * A published month's frozen list. A photo taken down or a supplier no longer public since then is left out;
     * the others keep their rank.
     *
     * @return Collection<int, array{rank: int, item: PortfolioItem, appreciations: int}>
     */
    public function frozen(MonthlyRanking $ranking): Collection
    {
        $items = $this->withDisplay(PortfolioItem::query())->publiclyVisible()
            ->whereIn('id', $ranking->entries()->select('portfolio_item_id'))->get()->keyBy('id');

        return $ranking->entries()->orderBy('rank')->get()
            ->filter(fn ($entry) => $items->has($entry->portfolio_item_id))
            ->map(fn ($entry) => ['rank' => $entry->rank, 'item' => $items[$entry->portfolio_item_id], 'appreciations' => $entry->appreciations_in_month])
            ->values();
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
            $entries = $this->live($month, $ranking->excluded_item_ids ?? []);
            if ($entries->isEmpty()) {
                throw new ApiException(422, 'RANKING_EMPTY', 'No public work was appreciated in this month, so there is nothing to publish.');
            }

            $ranking->entries()->delete();
            $ranking->entries()->createMany($entries->map(fn (array $entry) => [
                'portfolio_item_id' => $entry['item']->id,
                'supplier_id' => $entry['item']->supplier_id,
                'rank' => $entry['rank'],
                'appreciations_in_month' => $entry['appreciations'],
            ])->all());
            $ranking->forceFill(['published_at' => now(), 'published_by_user_id' => $admin->id])->save();
            $this->audit->record('ranking.published', $admin, $ranking, changes: ['month' => $month, 'entries' => $entries->count()]);
            $this->notify($ranking, $entries);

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
        $top = $this->frozen($ranking)->take(4);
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
     * Tells each ranked supplier's active members their best rank. `notified_supplier_ids` holds the suppliers last told
     * they are on the list, so one that lost its place in a corrected list is told too (O-06).
     */
    private function notify(MonthlyRanking $ranking, Collection $entries): void
    {
        $notified = collect($ranking->notified_supplier_ids ?? []);
        $link = '/best-of/'.$ranking->month;
        foreach ($entries->groupBy(fn (array $entry) => $entry['item']->supplier_id) as $supplierId => $places) {
            $rank = $places->min('rank');
            $members = Supplier::query()->find($supplierId)?->members()->wherePivotNotNull('accepted_at')->where('users.status', UserStatus::Active)->get() ?? collect();
            Notification::send($members, new InAppNotice('ranking.best_of_month', "Your work is #{$rank} in {$ranking->title}",
                ($notified->contains($supplierId) ? 'The list is published again. ' : '').'Ranked by appreciations from foreventsPh members. Share the list with your clients.', $link));
        }
        $listed = $entries->map(fn (array $entry) => $entry['item']->supplier_id)->unique();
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
        $bytes = isset($variant['path']) ? Storage::disk($variant['disk'] ?? 'public')->get($variant['path']) : null;
        $image = $bytes === null ? false : @imagecreatefromstring($bytes);

        return $image === false ? null : $image;
    }
}
