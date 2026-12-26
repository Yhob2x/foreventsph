<?php

namespace App\Services\ContentStudio;

use App\Enums\ContentMetric;
use App\Enums\PortfolioItemVisibility;
use App\Enums\VerificationStatus;
use App\Models\Location;
use App\Models\PortfolioAlbum;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierService;
use App\Services\Analytics\MarketReport;
use App\Support\ContentStudio\ContentPeriod;
use App\Support\LocalDate;

/**
 * Marketplace figures for posts (WP-9.19): sums only, no business and no person. A figure below its minimum is not
 * offered; the record says why.
 */
final class ContentStatistics
{
    /** Figures that can stand alone in a milestone post. */
    public const MILESTONES = ['suppliers', 'services', 'portfolios', 'towns'];

    public function __construct(private readonly ContentRankings $rankings) {}

    /**
     * @param  array<string, mixed>  $filters
     * @return array{payload: array<string, mixed>, methodology: array<string, mixed>}
     */
    public function build(array $filters): array
    {
        $period = ContentPeriod::from($filters);
        $location = isset($filters['location']) ? Location::query()->active()->where('slug', $filters['location'])->firstOrFail() : null;
        [$shown, $hidden] = collect($this->figures($period, $location))->partition(fn (array $figure) => $figure['enough']);
        if ($shown->count() < 2) {
            throw ContentRankings::notEnough('Fewer than 2 figures have enough data for this choice. Choose a longer period or all locations.');
        }

        return [
            'payload' => [
                'shape' => 'stats', 'period' => $period->toArray(), 'location' => $location?->name, 'suppliers' => [],
                'stats' => $shown->map(fn (array $figure) => array_intersect_key($figure, array_flip(['key', 'label', 'value', 'rows'])))->values()->all(),
                'basis' => 'Recorded on foreventsPh as of '.LocalDate::now()->format('j F Y').($shown->contains(fn (array $figure) => $figure['in_period']) ? ". Period: {$period->label()}." : '.'),
            ],
            'methodology' => [
                'metric' => 'Marketplace figures', 'period' => $period->toArray(), 'location' => $location?->name, 'generated_at' => now()->toIso8601String(),
                'figures' => $shown->map(fn (array $figure) => array_diff_key($figure, ['enough' => 1, 'in_period' => 1]))->values()->all(),
                'hidden' => $hidden->map(fn (array $figure) => ['label' => $figure['label'], 'reason' => 'Below the minimum for a public figure.'])->values()->all(),
            ],
        ];
    }

    /** One present-day figure for a milestone post. @return array<string, mixed> */
    public function milestone(string $key): array
    {
        $figure = collect($this->figures(ContentPeriod::from([]), null))->firstWhere('key', $key);
        if (! $figure['enough']) {
            throw ContentRankings::notEnough("There is nothing to count yet for \"{$figure['label']}\".");
        }

        return $figure;
    }

    /** @return list<array<string, mixed>> */
    private function figures(ContentPeriod $period, ?Location $location): array
    {
        $here = fn () => Supplier::query()->publiclyEligible()->when($location, fn ($q) => $q->matchingDiscovery(['location' => $location->slug]));
        $ids = $here()->select('suppliers.id');
        $towns = $here()->join('locations as base', 'base.id', '=', 'suppliers.base_location_id')->where('base.is_active', true)
            ->groupBy('base.name')->selectRaw('base.name AS name, COUNT(*) AS total')->toBase()->get()
            ->sortBy([['total', 'desc'], ['name', 'asc']])->values();
        $views = $location === null ? $this->rankings->categoryValues(ContentMetric::ProfileViews, $period) : collect();
        $names = SupplierCategory::query()->active()->pluck('name', 'id');
        $services = $views->filter(fn (int $total, int $id) => $total > 0 && $names->has($id))->map(fn (int $total, int $id) => ['name' => $names[$id], 'total' => $total])
            ->sortBy([['total', 'desc'], ['name', 'asc']])->values();
        $now = 'Now';
        $figure = fn (string $key, string $label, int $value, int $minimum, string $definition, string $source, bool $inPeriod = false, array $rows = []) => [
            'key' => $key, 'label' => $label, 'value' => $rows === [] ? $value : null, 'rows' => $rows, 'definition' => $definition, 'source' => $source,
            'period' => $inPeriod ? $period->label() : $now, 'updated_at' => now()->toIso8601String(), 'enough' => $value >= $minimum, 'in_period' => $inPeriod,
        ];
        $between = fn ($query, string $column) => $query->where($column, '>=', $period->since())->where($column, '<', $period->until());

        return array_values(array_filter([
            $figure('suppliers', 'Published suppliers', $here()->count(), 1, 'Businesses with a public profile now.', 'suppliers'),
            $figure('services', 'Services listed', SupplierService::query()->where('is_active', true)->whereIn('supplier_id', $ids)->count(), 1, 'Active services on public profiles.', 'supplier_services'),
            $figure('portfolios', 'Portfolio albums', PortfolioAlbum::query()->where('visibility', PortfolioItemVisibility::Visible)->whereIn('supplier_id', $ids)->whereHas('items', fn ($q) => $q->publicWork())->count(), 1, 'Visible albums with at least one public photo or video, on public profiles.', 'portfolio_albums'),
            $figure('categories', 'Event services available', SupplierCategory::query()->active()->whereHas('suppliers', fn ($q) => $q->whereIn('suppliers.id', $ids))->count(), 1, 'Kinds of service with at least one public business.', 'supplier_categories'),
            $figure('towns', 'Towns with suppliers', $towns->count(), 1, 'Towns where at least one public business is based.', 'suppliers.base_location_id'),
            // Registrations have no public place yet, so they are only counted for all locations.
            $location === null ? $figure('registrations', 'New business sign-ups', $between(Supplier::query(), 'created_at')->count(), 3, 'Businesses added in the period, published or not.', 'suppliers.created_at', true) : null,
            $figure('verified', 'Newly verified suppliers', $between($here()->where('verification_status', VerificationStatus::Verified), 'verified_at')->count(), 1, 'Public businesses verified in the period.', 'suppliers.verified_at', true),
            // Below 10 the number could point at one customer.
            $figure('inquiries', 'Inquiries sent', MarketReport::inquiries($period->since(), $period->until())->whereIn('supplier_id', $ids)->count(), 10, 'Inquiries to public businesses in the period, without spam.', 'supplier_inquiries', true),
            $figure('by_town', 'Suppliers by town', $towns->count(), 2, 'Public businesses by the town they are based in; the five largest.', 'suppliers.base_location_id', false,
                $towns->take(5)->map(fn (object $row) => ['name' => $row->name, 'value' => (int) $row->total])->all()),
            $location === null ? $figure('top_services', 'Most viewed services', $services->count() >= 3 ? (int) $services->sum('total') : 0, 20, 'Services whose businesses had the most profile views in the period, most first. Activity counts for a business\'s main service.', 'supplier_daily_stats', true,
                $services->take(3)->map(fn (array $row) => ['name' => $row['name'], 'value' => null])->all()) : null,
        ]));
    }
}
