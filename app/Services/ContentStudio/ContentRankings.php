<?php

namespace App\Services\ContentStudio;

use App\Enums\ContentMetric;
use App\Enums\ContentType;
use App\Exceptions\ApiException;
use App\Models\Location;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Services\Analytics\MarketReport;
use App\Services\Rankings\SupplierRankingService;
use App\Support\ContentStudio\ContentPeriod;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Rankings for social media posts (WP-9.19), counted from stored activity when asked. Businesses must be public, not
 * left out of rankings by an admin, and have agreed to be shown. Plans, badges and paid places play no part. The
 * answer holds the public list and, apart from it, the numbers behind it for the calculation record.
 */
final class ContentRankings
{
    public const MIN_SIZE = 3;

    public const MAX_SIZE = 10;

    /** Less activity than this in all, and the order says nothing. */
    public const MIN_TOTAL = ['profile_views' => 20, 'inquiries' => 10, 'new_work' => 5, 'searches' => 20, 'portfolio_views' => 20, 'published' => 1];

    /** Places kept in the calculation record. */
    private const RECORD = 50;

    private const TIES = 'Equal numbers: the business published on foreventsPh first comes first, then by profile address.';

    /**
     * @param  array<string, mixed>  $filters  validated step 2
     * @return array{payload: array<string, mixed>, methodology: array<string, mixed>}
     */
    public function build(ContentType $type, array $filters): array
    {
        $metric = ContentMetric::tryFrom($filters['metric'] ?? '') ?? $type->metrics()[0];
        $period = $metric === ContentMetric::PortfolioViews ? null : ContentPeriod::from($filters);
        $location = isset($filters['location']) ? Location::query()->active()->where('slug', $filters['location'])->firstOrFail() : null;
        $category = isset($filters['category']) ? SupplierCategory::query()->active()->where('slug', $filters['category'])->firstOrFail() : null;

        return match (true) {
            $type->ranksCategories() => $this->categories($type, $metric, $period, $filters),
            $metric === ContentMetric::PortfolioViews => $this->portfolios($filters, $location, $category),
            default => $this->suppliers($type, $metric, $period, $filters, $location, $category),
        };
    }

    /** Businesses that can be compared. @return Builder<Supplier> */
    private function pool(?Location $location, ?SupplierCategory $category, array $leftOut = []): Builder
    {
        return SupplierRankingService::rankable()->promotable()
            ->matchingDiscovery(array_filter(['category' => $category?->slug, 'location' => $location?->slug]))
            ->whereNotIn('suppliers.ulid', array_column($leftOut, 'supplier'));
    }

    private function suppliers(ContentType $type, ContentMetric $metric, ContentPeriod $period, array $filters, ?Location $location, ?SupplierCategory $category): array
    {
        $leftOut = $filters['left_out'] ?? [];
        $isNew = $metric === ContentMetric::Published;
        $pool = $this->pool($location, $category, $leftOut)->toBase()->get(['suppliers.id', 'suppliers.slug', 'suppliers.name', 'suppliers.published_at']);
        if (! $isNew) {
            $this->assertEnough($pool->count());
        }

        $values = $isNew ? collect() : $this->values($metric, $period, $pool->pluck('id'));
        $before = $type->isTrend() ? $this->values($metric, $period->previous(), $pool->pluck('id')) : collect();
        $rows = $pool->map(function (object $row) use ($type, $values, $before, $period, $isNew) {
            $published = $row->published_at === null ? null : Carbon::parse($row->published_at);
            $row->value = (int) ($values[$row->id] ?? 0);
            $row->previous = (int) ($before[$row->id] ?? 0);
            $row->score = match (true) {
                $isNew => $published !== null && $published->gte($period->since()) && $published->lt($period->until()) ? $published->getTimestamp() : 0,
                // Growth only between real bases, and only for a business that was there the whole time.
                $type->isTrend() => $published !== null && $published->lte($period->previous()->since()) ? self::growth($row->value, $row->previous) : 0,
                default => $row->value,
            };

            return $row;
        })->filter(fn (object $row) => $row->score > 0)
            ->sort(fn (object $a, object $b) => [$b->score, (string) $a->published_at, $a->slug] <=> [$a->score, (string) $b->published_at, $b->slug])->values();
        $this->assertActivity($rows, $metric, $isNew ? 1 : self::MIN_SIZE);

        $top = $rows->take($this->size($filters));
        $suppliers = Supplier::query()->whereIn('id', $top->pluck('id'))->with([
            'baseLocation', 'categories' => fn ($q) => $q->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order'),
        ])->get()->keyBy('id');
        $entries = $top->map(fn (object $row, int $i) => ['place' => $i + 1] + self::supplier($suppliers[$row->id]))->all();
        $compared = $pool->count();
        $among = $compared === 1 ? '1 business that agreed to be shown' : "{$compared} businesses that agreed to be shown";

        return [
            'payload' => [
                'shape' => 'ranking', 'ordered' => ! $isNew, 'entries' => $entries, 'period' => $period->toArray(),
                'location' => $location?->name, 'category' => $category?->name,
                'basis' => $isNew ? "First published on foreventsPh {$period->label()}."
                    : 'Ranked by '.($type->isTrend() ? 'growth in ' : '').$metric->phrase().', '.$period->label().", among {$among}. Not a rating.",
                'suppliers' => array_column($entries, 'supplier'),
            ],
            'methodology' => $this->methodology($metric, $period, $type->isTrend(), $compared, $filters, [
                'Published and not suspended, with an active service, a service area and a Facebook link.',
                'The business owner agreed to be shown in foreventsPh posts.',
                'Not left out of rankings by an administrator.',
                ...($type->isTrend() ? ['Published before the earlier period began, with at least '.SupplierRankingService::RISING_MIN_VIEWS.' now and '.SupplierRankingService::RISING_MIN_BASE.' before.'] : []),
            ], self::TIES, $rows->take(self::RECORD)->map(fn (object $row, int $i) => [
                'place' => $i + 1, 'name' => "{$row->name} ({$row->slug})", 'value' => $isNew ? LocalDate::now()->setTimestamp($row->score)->toDateString() : $row->value,
            ] + ($type->isTrend() ? ['previous' => $row->previous] : []))->all(), $location, $category),
        ];
    }

    private function portfolios(array $filters, ?Location $location, ?SupplierCategory $category): array
    {
        $pool = $this->pool($location, $category, $filters['left_out'] ?? []);
        $compared = (clone $pool)->count();
        $this->assertEnough($compared);
        // shortcut: sums every album of the pool in PHP; fine at Negros scale, move order and limit into SQL past some ten thousand albums.
        $rows = PortfolioAlbum::query()->whereIn('supplier_id', (clone $pool)->select('suppliers.id'))->where('visibility', 'visible')
            ->withSum(['items as views' => fn ($q) => $q->publicWork()], 'views_count')->with(['supplier.baseLocation', 'supplier.categories'])->get()
            ->filter(fn (PortfolioAlbum $album) => (int) $album->views > 0)
            ->each(fn (PortfolioAlbum $album) => $album->value = (int) $album->views)
            ->sort(fn ($a, $b) => [$b->value, (string) $a->supplier->published_at, $a->ulid] <=> [$a->value, (string) $b->supplier->published_at, $b->ulid])->values();
        $this->assertActivity($rows, ContentMetric::PortfolioViews, self::MIN_SIZE);
        $entries = $rows->take($this->size($filters))->map(fn (PortfolioAlbum $album, int $i) => [
            ...self::supplier($album->supplier), 'place' => $i + 1, 'name' => $album->title, 'category' => 'by '.$album->supplier->name, 'album' => $album->ulid,
        ])->all();
        $asOf = LocalDate::now()->format('j F Y');

        return [
            'payload' => [
                'shape' => 'ranking', 'ordered' => true, 'entries' => $entries, 'period' => null, 'location' => $location?->name, 'category' => $category?->name,
                'basis' => "Ranked by photo views since publication, as of {$asOf}, among {$compared} businesses that agreed to be shown. Not a rating.",
                'suppliers' => array_values(array_unique(array_column($entries, 'supplier'))),
            ],
            'methodology' => $this->methodology(ContentMetric::PortfolioViews, null, false, $compared, $filters, [
                'Visible albums with public photos, of published businesses whose owner agreed to be shown.',
                'Not left out of rankings by an administrator.',
            ], 'Equal numbers: the album of the business published first comes first, then the older album.',
                $rows->take(self::RECORD)->map(fn (PortfolioAlbum $album, int $i) => ['place' => $i + 1, 'name' => "{$album->title} ({$album->supplier->slug})", 'value' => $album->value])->all(), $location, $category),
        ];
    }

    /** Services, so no business is named and no consent is needed. */
    private function categories(ContentType $type, ContentMetric $metric, ContentPeriod $period, array $filters): array
    {
        $categories = SupplierCategory::query()->active()->withCount(['suppliers as businesses' => fn ($q) => $q->publiclyEligible()])->get()
            ->where('businesses', '>', 0)->values();
        if ($categories->count() < self::MIN_SIZE) {
            throw self::notEnough('Fewer than '.self::MIN_SIZE.' services have a published business, so there is nothing to compare yet.');
        }
        $values = $this->categoryValues($metric, $period);
        $before = $type->isTrend() ? $this->categoryValues($metric, $period->previous()) : collect();
        $rows = $categories->map(function (SupplierCategory $category) use ($type, $values, $before) {
            $value = (int) ($values[$category->id] ?? 0);
            $previous = (int) ($before[$category->id] ?? 0);

            return (object) ['name' => $category->name, 'slug' => $category->slug, 'businesses' => (int) $category->businesses, 'value' => $value, 'previous' => $previous,
                'score' => $type->isTrend() ? self::growth($value, $previous) : $value];
        })->filter(fn (object $row) => $row->score > 0)
            ->sort(fn (object $a, object $b) => [$b->score, $a->name] <=> [$a->score, $b->name])->values();
        $this->assertActivity($rows, $metric, self::MIN_SIZE);

        return [
            'payload' => [
                'shape' => 'ranking', 'ordered' => true, 'period' => $period->toArray(), 'location' => null, 'category' => null, 'suppliers' => [],
                'entries' => $rows->take($this->size($filters))->map(fn (object $row, int $i) => [
                    'place' => $i + 1, 'supplier' => null, 'slug' => $row->slug, 'name' => $row->name, 'town' => null,
                    'category' => $row->businesses.($row->businesses === 1 ? ' supplier' : ' suppliers'),
                ])->all(),
                'basis' => 'Ranked by '.($type->isTrend() ? 'growth in ' : '').($metric === ContentMetric::Inquiries ? 'inquiries sent' : $metric->phrase()).', '.$period->label().", among {$categories->count()} services.",
            ],
            'methodology' => $this->methodology($metric, $period, $type->isTrend(), $categories->count(), $filters, [
                'Active services with at least one published business.',
                ...($metric === ContentMetric::Searches ? [] : ['Activity of a business counts for its main service.']),
                ...($type->isTrend() ? ['At least '.SupplierRankingService::RISING_MIN_VIEWS.' now and '.SupplierRankingService::RISING_MIN_BASE.' before.'] : []),
            ], 'Equal numbers: alphabetical order.', $rows->take(self::RECORD)->map(fn (object $row, int $i) => ['place' => $i + 1, 'name' => $row->name, 'value' => $row->value]
                + ($type->isTrend() ? ['previous' => $row->previous] : []))->all()),
        ];
    }

    /** @param Collection<int, int> $ids @return Collection<int, int> supplier id => number */
    public function values(ContentMetric $metric, ContentPeriod $period, Collection $ids): Collection
    {
        return match ($metric) {
            ContentMetric::ProfileViews => DB::table('supplier_daily_stats')->whereIntegerInRaw('supplier_id', $ids)
                ->whereBetween('stat_date', [$period->from->toDateString(), $period->to->toDateString()])
                ->groupBy('supplier_id')->selectRaw('supplier_id, SUM(profile_views) - SUM(featured_views) AS total')->pluck('total', 'supplier_id')
                ->map(fn ($total) => max(0, (int) $total)),
            ContentMetric::Inquiries => $this->inquirers($period, $ids),
            ContentMetric::NewWork => PortfolioItem::query()->publicWork()->whereIntegerInRaw('supplier_id', $ids)
                ->where('created_at', '>=', $period->since())->where('created_at', '<', $period->until())->toBase()->get(['supplier_id', 'created_at'])
                ->groupBy('supplier_id')->map(fn (Collection $rows) => $rows->map(fn (object $row) => Carbon::parse($row->created_at)->setTimezone(LocalDate::TIMEZONE)->toDateString())->unique()->count()),
            default => collect(),
        };
    }

    /**
     * Different people per business. A person is known by account, email, mobile number or, as a guest, by connection:
     * an inquiry that shares any of these with an earlier one to the same business is the same person.
     *
     * @param  Collection<int, int>|null  $ids
     * @return Collection<int, int>
     */
    private function inquirers(ContentPeriod $period, ?Collection $ids = null): Collection
    {
        $seen = $people = [];
        $rows = MarketReport::inquiries($period->since(), $period->until())->join('suppliers as s', 's.id', '=', 'supplier_inquiries.supplier_id')
            ->when($ids !== null, fn ($q) => $q->whereIntegerInRaw('supplier_inquiries.supplier_id', $ids))
            ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('supplier_users as su')->whereColumn('su.supplier_id', 's.id')->whereColumn('su.user_id', 'supplier_inquiries.customer_user_id'))
            ->where(fn ($q) => $q->whereNull('s.public_email')->orWhereNull('supplier_inquiries.contact_email')->orWhereRaw('LOWER(s.public_email) <> LOWER(supplier_inquiries.contact_email)'))
            ->orderBy('supplier_inquiries.id')
            ->get(['supplier_inquiries.id', 'supplier_inquiries.supplier_id', 'customer_user_id', 'contact_email', 'contact_mobile', 'ip_hash']);
        foreach ($rows as $row) {
            $marks = array_filter([
                $row->customer_user_id === null ? null : "u{$row->customer_user_id}",
                filled($row->contact_email) ? 'e'.mb_strtolower(trim($row->contact_email)) : null,
                filled($row->contact_mobile) ? 'm'.substr((string) preg_replace('/\D/', '', $row->contact_mobile), -10) : null,
                $row->customer_user_id === null && $row->ip_hash !== null ? "i{$row->ip_hash}" : null,
            ]);
            $known = array_filter($marks, fn (string $mark) => isset($seen[$row->supplier_id][$mark]));
            foreach ($marks as $mark) {
                $seen[$row->supplier_id][$mark] = true;
            }
            if ($known === []) {
                $people[$row->supplier_id] = ($people[$row->supplier_id] ?? 0) + 1;
            }
        }

        return collect($people);
    }

    /** @return Collection<int, int> category id => number */
    public function categoryValues(ContentMetric $metric, ContentPeriod $period): Collection
    {
        if ($metric === ContentMetric::Searches) {
            return DB::table('search_logs')->whereBetween('searched_on', [$period->from->toDateString(), $period->to->toDateString()])
                ->selectRaw('COALESCE(category_id, matched_category_id) AS place, COUNT(*) AS total')->groupBy('place')->pluck('total', 'place');
        }
        $main = DB::table('supplier_category_assignments')->where('is_primary', true)->pluck('supplier_category_id', 'supplier_id');
        $public = Supplier::query()->publiclyEligible()->pluck('suppliers.id');
        $values = $metric === ContentMetric::Inquiries ? $this->inquirers($period, $public) : $this->values($metric, $period, $public);

        return $values->groupBy(fn (int $value, int $supplier) => $main[$supplier] ?? 0)->map->sum();
    }

    /** @return array<string, mixed> public details of a business as a post names it */
    public static function supplier(Supplier $supplier): array
    {
        return [
            'supplier' => $supplier->ulid, 'slug' => $supplier->slug, 'name' => $supplier->name,
            'category' => $supplier->categories->firstWhere('is_active', true)?->name,
            'town' => $supplier->baseLocation?->is_active ? $supplier->baseLocation->name : null,
        ];
    }

    public static function notEnough(string $message): ApiException
    {
        return new ApiException(422, 'CONTENT_NOT_ENOUGH_DATA', $message);
    }

    private static function growth(int $now, int $before): float
    {
        $ratio = $now >= SupplierRankingService::RISING_MIN_VIEWS && $before >= SupplierRankingService::RISING_MIN_BASE ? $now / $before : 0;

        return $ratio > 1 ? $ratio : 0;
    }

    private function size(array $filters): int
    {
        return (int) ($filters['size'] ?? 5);
    }

    private function assertEnough(int $compared): void
    {
        if ($compared < SupplierRankingService::MIN_ELIGIBLE) {
            throw self::notEnough("Only {$compared} published ".($compared === 1 ? 'business' : 'businesses').' that agreed to be shown '.($compared === 1 ? 'matches' : 'match')
                .' this choice. A ranking needs at least '.SupplierRankingService::MIN_ELIGIBLE.'. Choose a wider area or service, or ask more businesses to turn on "foreventsPh posts" under Recognition.');
        }
    }

    /** @param Collection<int, object> $rows those with activity */
    private function assertActivity(Collection $rows, ContentMetric $metric, int $places): void
    {
        $total = $metric === ContentMetric::Published ? $rows->count() : $rows->sum('value');
        if ($rows->count() < $places || $total < self::MIN_TOTAL[$metric->value]) {
            throw self::notEnough($metric === ContentMetric::Published
                ? 'No business that agreed to be shown was published in this period. Choose a longer period or a wider area.'
                : "Not enough recorded activity for this list: {$rows->count()} with activity and {$total} in all ({$metric->label()}). It needs at least {$places} with activity and ".self::MIN_TOTAL[$metric->value].' in all. Choose a longer period or another count.');
        }
    }

    private function methodology(ContentMetric $metric, ?ContentPeriod $period, bool $trend, int $compared, array $filters, array $rules, string $ties, array $record, ?Location $location = null, ?SupplierCategory $category = null): array
    {
        return [
            'metric' => $metric->label(),
            'period' => $period?->toArray(),
            'compared' => $compared,
            'source' => $metric->source(),
            'calculation' => $metric->calculation().($trend ? ' Then divided by the same number for '.$period->previous()->label().'.' : ''),
            'rules' => $rules,
            'tie_break' => $ties,
            'location' => $location?->name, 'category' => $category?->name,
            'left_out' => array_map(fn (array $row) => ['name' => Supplier::query()->where('ulid', $row['supplier'])->value('name'), 'reason' => $row['reason']], $filters['left_out'] ?? []),
            'record' => $record,
            'generated_at' => now()->toIso8601String(),
        ];
    }
}
