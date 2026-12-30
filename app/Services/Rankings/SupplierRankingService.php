<?php

namespace App\Services\Rankings;

use App\Enums\LocationType;
use App\Enums\ModerationActionType;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\AuditLog;
use App\Models\Location;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Moderation\ModerationActionService;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use App\Support\Media\DrivePhotos;
use App\Support\ShareCards\SupplierRankingCard;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Public supplier rankings (owner request 2026-12-24, lifting D-2; D-4 kept): four lists from stored real data, over
 * publicly eligible suppliers only. Never sold; featured placement, plans, badges and levels play no part, and
 * nothing here feeds search or feed order (MASTER_BLUEPRINT §7.4). A list shows only when at least MIN_ELIGIBLE
 * public suppliers are compared. Profile view counts are private: entries carry ranks, never view numbers.
 *
 * Computed on request from the live tables and cached for an hour: no snapshot table, and views_30d is already
 * refreshed nightly by suppliers:refresh-views.
 */
class SupplierRankingService
{
    public function __construct(private readonly SupplierRankingCard $card) {}

    public const SIZE = 10;

    /** D-4: fewer public suppliers than this in a category or town and the list is not shown. */
    public const MIN_ELIGIBLE = 5;

    public const CACHE_SECONDS = 3600;

    /** Rising: on foreventsPh this long, with this many profile views this month and last month. */
    public const RISING_MIN_DAYS = 30;

    public const RISING_MIN_VIEWS = 20;

    public const RISING_MIN_BASE = 10;

    /** Fair counting of appreciations (owner decision 2026-12-24), said once for every list that uses them. */
    private const FAIR = [
        'Each account counts at most once per supplier per week (Philippine time), and toward at most 20 suppliers a week.',
        'Only accounts at least 7 days old with a verified email count; the business\'s own team and accounts using its contact email never count.',
        'Anything taken back no longer counts.',
    ];

    private const TIES = 'Ties go to the higher response rate, then to the supplier on foreventsPh longer.';

    /** @var array<string, array{lead: string, window: string, rules: list<string>}> each rule one plain sentence; the first says what is ranked */
    public const LISTS = [
        'top' => ['lead' => 'Most appreciated', 'window' => ', last 90 days', 'rules' => [
            'Ranked by appreciations foreventsPh members gave the supplier\'s public work in the last 90 days.',
            ...self::FAIR,
            'The score is the square root of the counted appreciations, so uploading more work does not outweigh real interest.',
            self::TIES,
        ]],
        'rising' => ['lead' => 'Rising', 'window' => ' this month', 'rules' => [
            'Ranked by how much profile views grew this month (Philippine time) compared with last month.',
            'Only suppliers on foreventsPh at least 30 days, with at least 20 profile views this month and 10 last month, are included.',
            self::TIES,
        ]],
        'most-viewed' => ['lead' => 'Most viewed', 'window' => ', last 30 days', 'rules' => [
            'Ranked by profile views in the last 30 days.',
            self::TIES,
        ]],
        'most-engaged' => ['lead' => 'Most engaged', 'window' => ', last 30 days', 'rules' => [
            'Ranked by appreciations of the supplier\'s public work plus saves of the supplier in the last 30 days.',
            ...self::FAIR,
            'Appreciations count as the square root of their number and each save counts as one, so uploading more work does not outweigh real interest.',
            self::TIES,
        ]],
    ];

    /** Spike review: this week's counted appreciations above this multiple of the previous 4-week weekly average, and at least SPIKE_MIN. */
    public const SPIKE_FACTOR = 3;

    public const SPIKE_MIN = 15;

    public const FAIR_ACCOUNT_DAYS = 7;

    /** @var array<string, Collection<int, int>> */
    private array $scores = [];

    private string $scoresAt = '';

    /** One account counts toward at most this many suppliers a week. */
    public const MAX_SUPPLIERS_PER_WEEK = 20;

    /** The dated period a rank holds for, for share cards: ranks change, so always "as of" a day. */
    public static function period(string $list): string
    {
        $today = LocalDate::now();
        $asOf = 'as of '.$today->format('j M Y');

        return match ($list) {
            'top' => "Last 90 days, {$asOf}",
            'rising' => $today->format('F Y').", {$asOf}",
            default => "Last 30 days, {$asOf}",
        };
    }

    public static function title(string $list, ?SupplierCategory $category = null, ?Location $town = null): string
    {
        $what = $category === null ? 'suppliers' : mb_strtolower($category->name).' suppliers';
        $where = $town === null ? '' : " in {$town->name}";

        return self::LISTS[$list]['lead']." {$what}{$where}".self::LISTS[$list]['window'];
    }

    /** A town a list can be filtered by: an active city or municipality. */
    public static function town(string $slug): ?Location
    {
        return Location::query()->active()->where('slug', $slug)
            ->whereIn('type', [LocationType::City, LocationType::Municipality])->first();
    }

    /**
     * One list. `eligible` is how many public suppliers were compared; below MIN_ELIGIBLE the entries are empty.
     *
     * @return array{eligible: int, entries: list<array<string, mixed>>}
     */
    public function list(string $list, ?SupplierCategory $category = null, ?Location $town = null): array
    {
        $key = 'rankings:'.self::generation().":{$list}:".($category?->id ?? '-').':'.($town?->id ?? '-');

        $cached = Cache::remember($key, self::CACHE_SECONDS, function () use ($list, $category, $town) {
            $pool = $this->pool($category, $town);
            $eligible = (clone $pool)->count();
            if ($eligible < self::MIN_ELIGIBLE) {
                return ['eligible' => $eligible, 'entries' => []];
            }

            $ranked = $this->ranked($list, $pool);
            $suppliers = Supplier::query()->whereIn('id', $ranked->pluck('id'))->with([
                'logo', 'baseLocation',
                'categories' => fn ($q) => $q->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order'),
                'previewPhotos' => fn ($q) => $q->limit(4),
            ])->get()->keyBy('id');

            return ['eligible' => $eligible, 'entries' => $ranked->values()->map(fn ($row, int $i) => self::present(
                $i + 1, $suppliers[$row->id]))->all()];
        });

        // A supplier suspended, unpublished or excluded since the list was cached drops out at once; the rest move up.
        $still = self::rankable()->whereIn('slug', array_column($cached['entries'], 'slug'))->pluck('slug')->flip();
        $cached['entries'] = collect($cached['entries'])->filter(fn ($entry) => $still->has($entry['slug']))
            ->values()->map(fn ($entry, int $i) => ['rank' => $i + 1] + $entry)->all();

        return $cached;
    }

    /** Publicly eligible and not left out by an admin. @return Builder<Supplier> */
    public static function rankable(): Builder
    {
        return Supplier::query()->publiclyEligible()->whereNull('suppliers.rankings_excluded_at');
    }

    /** Cached lists are keyed by this; an admin exclusion moves it so every list is computed again. */
    public static function generation(): int
    {
        return (int) Cache::get('rankings:generation', 0);
    }

    public static function forgetCached(): void
    {
        Cache::forever('rankings:generation', self::generation() + 1);
    }

    /** Leave a business out of every ranking (true) or bring it back (false), with a reason the supplier reads; audited. */
    public function exclude(Supplier $supplier, User $admin, bool $excluded, ?string $reason): void
    {
        DB::transaction(function () use ($supplier, $admin, $excluded, $reason) {
            $locked = Supplier::query()->whereKey($supplier->id)->lockForUpdate()->firstOrFail();
            if (($locked->rankings_excluded_at !== null) === $excluded) {
                throw new ApiException(409, 'RANKING_UNCHANGED', 'Another admin already did this. Reload the page.');
            }
            $locked->forceFill([
                'rankings_excluded_at' => $excluded ? now() : null,
                'rankings_exclusion_reason' => $excluded ? $reason : null,
            ])->saveQuietly();
            app(AuditLogger::class)->record($excluded ? 'ranking.supplier_excluded' : 'ranking.supplier_restored', $admin, $locked, reason: $reason);
            $decisions = app(ModerationActionService::class);
            if ($excluded) {
                $decisions->record(ModerationActionType::RankingsExcluded, ['supplier_id' => $locked->id], $admin, (string) $reason);
                InAppNotice::toSupplier($locked, 'ranking.supplier_excluded', 'Left out of rankings', "{$locked->name} no longer appears in public rankings. The reason is on your dashboard.", '');
            } else {
                $decisions->lift([ModerationActionType::RankingsExcluded], ['supplier_id' => $locked->id]);
                InAppNotice::toSupplier($locked, 'ranking.supplier_restored', 'Back in rankings', "{$locked->name} can appear in public rankings again.", '');
            }
        });
        self::forgetCached();
        Storage::disk('local')->deleteDirectory("share-cards/rankings/{$supplier->ulid}");
    }

    /**
     * The hub: the lists with a supplier on them, and the categories, towns and pairs with at least MIN_ELIGIBLE public suppliers. A supplier
     * counts in a town it serves, or whose province it serves (as discovery filters do, BR-041).
     *
     * @return array{lists: list<string>, categories: list<array{slug: string, name: string}>, towns: list<array{slug: string, name: string}>, pairs: list<array{category: string, town: string}>}
     */
    public function hub(): array
    {
        return Cache::remember('rankings:'.self::generation().':hub-lists', self::CACHE_SECONDS, function () {
            $suppliers = self::rankable()->with([
                'categories' => fn ($q) => $q->where('supplier_categories.is_active', true),
                'serviceAreas' => fn ($q) => $q->where('locations.is_active', true),
            ])->get(['id']);
            $towns = Location::query()->active()->whereIn('type', [LocationType::City, LocationType::Municipality])
                ->orderBy('name')->get(['id', 'slug', 'name', 'parent_id', 'province_id']);
            $categories = SupplierCategory::query()->active()->orderBy('sort_order')->orderBy('name')->get(['id', 'slug', 'name']);

            // Counted in one pass over the suppliers, not once per category and town.
            $inCategory = $inTown = $inBoth = [];
            foreach ($suppliers as $supplier) {
                $areas = $supplier->serviceAreas->pluck('id', 'id');
                $served = $towns->filter(fn (Location $t) => $areas->hasAny([$t->id, $t->parent_id, $t->province_id]))->pluck('id');
                foreach ($served as $town) {
                    $inTown[$town] = ($inTown[$town] ?? 0) + 1;
                }
                foreach ($supplier->categories->pluck('id')->unique() as $category) {
                    $inCategory[$category] = ($inCategory[$category] ?? 0) + 1;
                    foreach ($served as $town) {
                        $inBoth["{$category}|{$town}"] = ($inBoth["{$category}|{$town}"] ?? 0) + 1;
                    }
                }
            }
            $enough = fn (int $count) => $count >= self::MIN_ELIGIBLE;

            return [
                'lists' => array_values(array_filter(array_keys(self::LISTS), fn (string $list) => $this->list($list)['entries'] !== [])),
                'categories' => $categories->filter(fn ($c) => $enough($inCategory[$c->id] ?? 0))->map(fn ($c) => $c->only(['slug', 'name']))->values()->all(),
                'towns' => $towns->filter(fn ($t) => $enough($inTown[$t->id] ?? 0))->map(fn ($t) => $t->only(['slug', 'name']))->values()->all(),
                'pairs' => $categories->flatMap(fn ($c) => $towns->filter(fn ($t) => $enough($inBoth["{$c->id}|{$t->id}"] ?? 0))
                    ->map(fn ($t) => ['category' => $c->slug, 'town' => $t->slug]))->values()->all(),
            ];
        });
    }

    /**
     * Where this supplier appears now, for its own dashboard and share cards: the four lists, and Most appreciated in
     * its main category, its base town, and both.
     *
     * @return list<array{list: string, rank: int, title: string, query: array<string, string>}>
     */
    public function placesOf(Supplier $supplier): array
    {
        $places = [];
        foreach ($this->scopesOf($supplier) as [$list, $c, $t]) {
            $rank = $this->rankOf($supplier, $list, $c, $t);
            if ($rank !== null) {
                $places[] = ['list' => $list, 'rank' => $rank, 'title' => self::title($list, $c, $t), 'query' => array_filter(['category' => $c?->slug, 'town' => $t?->slug])];
            }
        }

        return $places;
    }

    /** Whether the supplier is now in the first $rank of one of those lists that compares at least $minEligible suppliers. */
    public function holdsTop(Supplier $supplier, int $rank, int $minEligible): bool
    {
        foreach ($this->scopesOf($supplier) as $scope) {
            $list = $this->list(...$scope);
            if ($list['eligible'] >= $minEligible && in_array($supplier->slug, array_column(array_slice($list['entries'], 0, $rank), 'slug'), true)) {
                return true;
            }
        }

        return false;
    }

    /** @return list<array{string, ?SupplierCategory, ?Location}> */
    private function scopesOf(Supplier $supplier): array
    {
        $category = $supplier->categories()->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order')->first();
        $town = $supplier->baseLocation !== null && $supplier->baseLocation->is_active
            && in_array($supplier->baseLocation->type, [LocationType::City, LocationType::Municipality], true) ? $supplier->baseLocation : null;

        $scopes = array_map(fn ($list) => [$list, null, null], array_keys(self::LISTS));
        if ($category !== null) {
            $scopes[] = ['top', $category, null];
        }
        if ($town !== null) {
            $scopes[] = ['top', null, $town];
        }
        if ($category !== null && $town !== null) {
            $scopes[] = ['top', $category, $town];
        }

        return $scopes;
    }

    /**
     * "More top … in …" under a shared link (owner request 2026-12-24): up to 4 other suppliers from one ranking list,
     * real entries only. The list the link named, else Most appreciated in the supplier's main category and town,
     * widening to the category, then the town, then everyone. Null when no list has anyone else.
     *
     * @return array{heading: string, list_url: string, browse_url: string, entries: list<array<string, mixed>>}|null
     */
    public function moreLike(Supplier $supplier, ?string $list = null, ?SupplierCategory $category = null, ?Location $town = null): ?array
    {
        if ($list !== null) {
            $scopes = [[$list, $category, $town]];
        } else {
            $category = $supplier->categories()->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order')->first();
            $base = $supplier->baseLocation;
            $town = $base !== null && $base->is_active && in_array($base->type, [LocationType::City, LocationType::Municipality], true) ? $base : null;
            // A repeated scope (no category or town) is only a second cached lookup.
            $scopes = [['top', $category, $town], ['top', $category, null], ['top', null, $town], ['top', null, null]];
        }
        foreach ($scopes as [$key, $c, $t]) {
            $others = collect($this->list($key, $c, $t)['entries'])->where('slug', '!=', $supplier->slug)->take(4)->values()->all();
            if ($others !== []) {
                $what = $c === null ? 'suppliers' : mb_strtolower($c->name).' suppliers';

                return [
                    'heading' => "More top {$what}".($t === null ? '' : " in {$t->name}"),
                    'list_url' => '/rankings/'.$key.(($q = http_build_query(array_filter(['category' => $c?->slug, 'town' => $t?->slug]))) === '' ? '' : "?{$q}"),
                    'browse_url' => '/?'.http_build_query(array_filter(['view' => 'suppliers', 'category' => $c?->slug, 'location' => $t?->slug])),
                    'entries' => $others,
                ];
            }
        }

        return null;
    }

    /** The rank the supplier holds in a list right now, or null. */
    public function rankOf(Supplier $supplier, string $list, ?SupplierCategory $category = null, ?Location $town = null): ?int
    {
        $entry = collect($this->list($list, $category, $town)['entries'])->firstWhere('slug', $supplier->slug);

        return $entry['rank'] ?? null;
    }

    /**
     * Appreciations that count (owner decision 2026-12-24): on public work only; rows, so an appreciation taken back
     * no longer counts and re-appreciating cannot add more than one per week. Fairness rules in fair().
     *
     * @return Collection<int, array{supplier_id: int, user_id: int, week: string}>
     */
    public function counted(CarbonInterface $since): Collection
    {
        return $this->fair(DB::table('portfolio_appreciations as act')
            ->join('portfolio_items as pi', 'pi.id', '=', 'act.portfolio_item_id')
            ->whereIn('pi.id', PortfolioItem::query()->publicWork()->select('portfolio_items.id'))
            ->where('act.created_at', '>=', $since), 'pi.supplier_id');
    }

    /** Saves that count, under the same rules as appreciations. @return Collection<int, array{supplier_id: int, user_id: int, week: string}> */
    public function countedSaves(CarbonInterface $since): Collection
    {
        return $this->fair(DB::table('favorites as act')->where('act.created_at', '>=', $since), 'act.supplier_id');
    }

    /** Rows of `act` by accounts that may decide a public ranking; needs `users as u` and `suppliers as s` joined. */
    public static function fairAccounts(QueryBuilder $query): void
    {
        $query->whereNotNull('u.email_verified_at')
            // Suspended accounts and accounts waiting for deletion do not decide a public ranking.
            ->where('u.status', UserStatus::Active->value)->whereNull('u.deletion_requested_at')
            ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('supplier_users as su')
                ->whereColumn('su.supplier_id', 's.id')->whereColumn('su.user_id', 'act.user_id'))
            ->where(fn ($q) => $q->whereNull('s.public_email')->orWhereRaw('LOWER(s.public_email) <> LOWER(u.email)'));
    }

    /** @param  object{account_created_at: ?string, created_at: string}  $row  both in UTC */
    public static function accountWasOldEnough(object $row): bool
    {
        return strtotime($row->account_created_at ?? 'now') + self::FAIR_ACCOUNT_DAYS * 86400 <= strtotime($row->created_at);
    }

    /**
     * Only active accounts (not suspended, no pending deletion) with a verified email that were at least 7 days old at the time; never the business's own team
     * (any role, invited or accepted) or an account using the business's public email; at most one per account,
     * supplier and Manila week; and per account and week only its first MAX_SUPPLIERS_PER_WEEK suppliers, so one
     * account cannot lift a whole category.
     *
     * @return Collection<int, array{supplier_id: int, user_id: int, week: string}>
     */
    private function fair(QueryBuilder $rows, string $supplierColumn): Collection
    {
        // shortcut: de-duplicates weeks in PHP so MySQL and SQLite agree; fine at Negros scale, move to SQL if activity reaches millions of rows.
        // One pass with lookups by key: Collection::unique() compares each row with all earlier ones (17 s at 60,000 rows).
        $activity = $rows->join('users as u', 'u.id', '=', 'act.user_id')
            ->join('suppliers as s', 's.id', '=', $supplierColumn)
            ->whereNull('s.deleted_at')
            ->tap(self::fairAccounts(...))
            ->orderBy('act.created_at')->orderBy('act.id')
            ->get(["{$supplierColumn} as supplier_id", 'act.user_id', 'act.created_at', 'u.created_at as account_created_at']);

        $counted = $seen = $suppliersInWeek = $weekOfHour = [];
        foreach ($activity as $row) {
            if (! self::accountWasOldEnough($row)) {
                continue;
            }
            $week = $weekOfHour[substr($row->created_at, 0, 13)] ??= Carbon::parse($row->created_at)->tz(LocalDate::TIMEZONE)->startOfWeek(Carbon::MONDAY)->toDateString();
            $account = "{$row->user_id}|{$week}";
            if (isset($seen["{$row->supplier_id}|{$account}"])) {
                continue;
            }
            $seen["{$row->supplier_id}|{$account}"] = true;
            $suppliersInWeek[$account] = ($suppliersInWeek[$account] ?? 0) + 1;
            if ($suppliersInWeek[$account] <= self::MAX_SUPPLIERS_PER_WEEK) {
                $counted[] = ['supplier_id' => (int) $row->supplier_id, 'user_id' => (int) $row->user_id, 'week' => $week];
            }
        }

        return collect($counted);
    }

    /**
     * Mark suppliers whose counted appreciations this Manila week are at least SPIKE_MIN and above SPIKE_FACTOR times
     * their previous 4-week weekly average, as an audit entry for admin review (once per supplier and week). Nothing
     * is removed automatically.
     *
     * @return list<int> supplier ids flagged now
     */
    public function flagSpikes(): array
    {
        $week = LocalDate::now()->startOfWeek(Carbon::MONDAY);
        $weeks = $this->counted($week->copy()->subWeeks(4)->utc())->groupBy('supplier_id');
        $flagged = [];
        foreach ($weeks as $supplierId => $rows) {
            $current = $rows->where('week', $week->toDateString())->count();
            $average = ($rows->count() - $current) / 4;
            if ($current < self::SPIKE_MIN || $current <= self::SPIKE_FACTOR * $average) {
                continue;
            }
            $supplier = Supplier::query()->find($supplierId);
            $already = AuditLog::query()->where('action', 'ranking.spike_flagged')
                ->where('auditable_type', $supplier->getMorphClass())->where('auditable_id', $supplierId)
                ->where('created_at', '>=', $week->copy()->utc())->exists();
            if (! $already) {
                app(AuditLogger::class)->record('ranking.spike_flagged', auditable: $supplier,
                    reason: 'Counted appreciations this week are well above the previous four weeks. Review; nothing was removed.',
                    changes: ['week' => $week->toDateString(), 'counted_this_week' => $current, 'previous_weekly_average' => round($average, 2)]);
                $flagged[] = $supplierId;
            }
        }

        return $flagged;
    }

    /** The achievement PNG for a rank the caller has checked is held now. Cached per content, like the share cards. */
    public function image(Supplier $supplier, int $rank, string $title, string $list, string $size): string
    {
        $period = self::period($list);
        $url = preg_replace('#^https?://#', '', rtrim((string) config('app.url'), '/')).'/suppliers/'.$supplier->slug;
        $logo = $supplier->logo?->visibility?->value === 'public' ? $supplier->logo : null;
        $key = md5(json_encode([SupplierRankingCard::VERSION, $size, $supplier->name, $logo?->id, $rank, $title, $period, $url]));
        $disk = Storage::disk('local');
        $folder = "share-cards/rankings/{$supplier->ulid}";
        $day = LocalDate::now()->format('Ymd');
        $path = "{$folder}/{$day}-{$key}.png";
        if ($disk->exists($path)) {
            return (string) $disk->get($path);
        }
        // The period is dated, so pictures of earlier days are never served again.
        $disk->delete(array_filter($disk->files($folder), fn ($file) => ! str_starts_with(basename($file), $day)));

        $variant = ($logo?->variants ?? [])['card'] ?? ($logo?->variants ?? [])['large'] ?? null;
        $bytes = app(DrivePhotos::class)->read($variant['path'] ?? null, $variant['disk'] ?? 'public');
        $picture = $bytes === null ? false : @imagecreatefromstring($bytes);
        $png = $this->card->render($supplier->name, $picture === false ? null : $picture, $rank, $title, $period, $url, $size);
        // A logo file missing right now must not leave a card without it in the cache.
        if ($logo === null || $picture !== false) {
            $disk->put($path, $png);
        }

        return $png;
    }

    /** @return Builder<Supplier> */
    private function pool(?SupplierCategory $category, ?Location $town): Builder
    {
        return self::rankable()
            ->matchingDiscovery(array_filter(['category' => $category?->slug, 'location' => $town?->slug]));
    }

    /**
     * Counted activity per supplier. Kept while one request reads several lists (a supplier's own places: up to seven),
     * for a minute at most and never past forgetCached(), as a queue worker can reuse this object.
     *
     * @param  'counted'|'countedSaves'  $kind
     * @return Collection<int, int>
     */
    private function scores(string $kind, int $days): Collection
    {
        $at = self::generation().now()->format(':YmdHi');
        if ($at !== $this->scoresAt) {
            [$this->scores, $this->scoresAt] = [[], $at];
        }

        return $this->scores["{$kind}:{$days}"] ??= $this->{$kind}(now()->subDays($days))->countBy('supplier_id');
    }

    /**
     * Rank the pool. Scores come from SQL; order and the cut are in PHP so ties sort the same on MySQL and SQLite.
     *
     * @param  Builder<Supplier>  $pool
     * @return Collection<int, object{id: int, score: int|float}>
     */
    private function ranked(string $list, Builder $pool): Collection
    {
        $query = $pool->toBase()->select(['suppliers.id', 'suppliers.published_at', 'suppliers.response_rate']);
        $counted = $saves = collect();

        if ($list === 'top') {
            $counted = $this->scores('counted', 90);
        } elseif ($list === 'most-engaged') {
            $counted = $this->scores('counted', 30);
            $saves = $this->scores('countedSaves', 30);
        } elseif ($list === 'most-viewed') {
            $query->addSelect('suppliers.views_30d as score');
        } else {
            $month = LocalDate::now()->startOfMonth();
            $views = fn ($from, $to) => DB::table('supplier_daily_stats')->whereColumn('supplier_daily_stats.supplier_id', 'suppliers.id')
                ->whereBetween('stat_date', [$from->toDateString(), $to->toDateString()])->selectRaw('coalesce(sum(profile_views) - sum(featured_views), 0)');
            $query->where('suppliers.published_at', '<=', now()->subDays(self::RISING_MIN_DAYS))
                ->selectSub($views($month, $month->copy()->endOfMonth()), 'this_month')
                ->selectSub($views($month->copy()->subMonth(), $month->copy()->subMonth()->endOfMonth()), 'last_month');
        }

        // shortcut: scores every public supplier in the pool in PHP; fine at Negros scale, move order and limit into SQL past a few thousand suppliers.
        return $query->get()
            ->map(function ($row) use ($list, $counted, $saves) {
                $row->score = match ($list) {
                    'top' => sqrt($counted[$row->id] ?? 0),
                    'most-engaged' => sqrt($counted[$row->id] ?? 0) + ($saves[$row->id] ?? 0),
                    // Growth only between real bases: a tiny last month would make any change look huge.
                    'rising' => (int) $row->this_month >= self::RISING_MIN_VIEWS && (int) $row->last_month >= self::RISING_MIN_BASE
                        ? (int) $row->this_month / (int) $row->last_month : 0,
                    default => (int) $row->score,
                };

                return $row;
            })
            ->filter(fn ($row) => $list === 'rising' ? $row->score > 1 : $row->score > 0)
            ->sort(fn ($a, $b) => [$b->score, $a->response_rate === null, -(float) $a->response_rate, (string) $a->published_at, $a->id]
                <=> [$a->score, $b->response_rate === null, -(float) $b->response_rate, (string) $b->published_at, $b->id])
            ->take(self::SIZE);
    }

    /** @return array<string, mixed> public fields only; no view or appreciation counts */
    private static function present(int $rank, Supplier $supplier): array
    {
        return [
            'rank' => $rank,
            'slug' => $supplier->slug,
            'name' => $supplier->name,
            'category' => $supplier->categories->first()?->name,
            'town' => $supplier->baseLocation?->is_active ? $supplier->baseLocation->name : null,
            'logo_url' => PublicSupplierResource::publicMediaUrl($supplier->logo),
            'photos' => $supplier->previewPhotos->map(fn ($item) => PublicSupplierResource::publicMediaUrl($item->mediaAsset))->filter()->values()->all(),
        ];
    }
}
