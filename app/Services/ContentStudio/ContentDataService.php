<?php

namespace App\Services\ContentStudio;

use App\Enums\ContentType;
use App\Enums\PortfolioItemVisibility;
use App\Enums\VerificationStatus;
use App\Models\Location;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierService;
use App\Services\Discovery\LandingPages;
use App\Support\ContentStudio\ClaimCheck;
use App\Support\ContentStudio\ContentPeriod;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Reads what a post shows from the database (WP-9.19): `payload` is the public part drawn on the picture, `methodology`
 * says where it came from. Only this class and the two it calls decide figures and names; the browser sends choices.
 */
final class ContentDataService
{
    public function __construct(private readonly ContentRankings $rankings, private readonly ContentStatistics $statistics, private readonly ContentPhotos $photos) {}

    /**
     * @param  array<string, mixed>  $filters  validated step 2
     * @return array{payload: array<string, mixed>, methodology: array<string, mixed>}
     */
    public function build(ContentType $type, array $filters): array
    {
        return match ($type->shape()) {
            'ranking' => $this->rankings->build($type, $filters),
            'stats' => $this->statistics->build($filters),
            'supplier' => $this->supplier($type, $filters),
            'category' => $this->category($filters),
            'location' => $this->location($filters),
            default => $this->text($type, $filters),
        };
    }

    /** Businesses an admin can choose for a post about one business. @return Builder<Supplier> */
    public function candidates(ContentType $type, array $filters = []): Builder
    {
        $query = Supplier::query()->promotable();
        if ($type === ContentType::NewlyVerified) {
            $period = ContentPeriod::from($filters);
            $query->where('verification_status', VerificationStatus::Verified)->where('verified_at', '>=', $period->since())->where('verified_at', '<', $period->until());
        }

        return $query;
    }

    private function supplier(ContentType $type, array $filters): array
    {
        $supplier = $this->candidates($type, $filters)->where('ulid', $filters['supplier'])->with(['categories', 'baseLocation', 'logo'])->first()
            ?? throw ValidationException::withMessages(['filters.supplier' => $type === ContentType::NewlyVerified ? 'Choose a business that was verified in this period and agreed to be shown.' : 'Choose a published business that agreed to be shown.']);
        $photos = $this->photos->usable()->where('supplier_id', $supplier->id)->orderBy('sort_order')->orderBy('id');
        [$item, $services] = [null, $supplier->services()->where('is_active', true)->orderBy('sort_order')->orderBy('name')->limit(4)->pluck('name')->all()];
        if ($type === ContentType::FeaturedPortfolio) {
            $album = PortfolioAlbum::query()->where('supplier_id', $supplier->id)->where('visibility', PortfolioItemVisibility::Visible)->where('ulid', $filters['album'])
                ->whereHas('items', fn ($q) => $q->publicWork())->first() ?? throw ValidationException::withMessages(['filters.album' => 'Choose a public album of this business.']);
            $item = $album->title;
            $photos->where('portfolio_album_id', $album->id);
        }
        if ($type === ContentType::FeaturedService) {
            $service = SupplierService::query()->where('supplier_id', $supplier->id)->where('is_active', true)->where('ulid', $filters['service'])->first()
                ?? throw ValidationException::withMessages(['filters.service' => 'Choose an active service of this business.']);
            $item = $service->name;
            $services = [];
        }
        $today = LocalDate::now();
        $intro = trim((string) ($supplier->tagline ?: $supplier->description));

        return [
            'payload' => [
                'shape' => 'supplier',
                'supplier' => ContentRankings::supplier($supplier) + [
                    // The business's own words from its public profile, never written here. Left out when they make a claim foreventsPh would repeat.
                    'intro' => $intro === '' || ClaimCheck::find($intro) !== null ? null : Str::limit($intro, 160, '…', preserveWords: true),
                    'services' => $services, 'has_logo' => ContentPhotos::path($supplier->logo) !== null,
                ],
                'item' => $item, 'month' => $today->format('F Y'),
                'basis' => $type === ContentType::NewlyVerified ? 'Business checked and verified by the foreventsPh team, '.$supplier->verified_at->setTimezone(LocalDate::TIMEZONE)->format('j F Y').'.'
                    : ($type === ContentType::SupplierOfTheMonth ? "Chosen by the foreventsPh team for {$today->format('F Y')}. Not a rating." : 'Chosen by the foreventsPh team. Not a rating.'),
                'photos' => $photos->limit(3)->pluck('ulid')->all(),
                'suppliers' => [$supplier->ulid],
            ],
            'methodology' => $this->method('Chosen by an administrator', 'Public business profile (suppliers, supplier_services, portfolio_items)', [
                'Published and not suspended, and the owner agreed to be shown in foreventsPh posts.',
                'Only details and photos that are public on the profile.',
                ...($type === ContentType::NewlyVerified ? ['Verified in the chosen period.'] : []),
            ]),
        ];
    }

    private function category(array $filters): array
    {
        $category = SupplierCategory::query()->active()->where('slug', $filters['category'])->firstOrFail();
        $location = isset($filters['location']) ? Location::query()->active()->where('slug', $filters['location'])->firstOrFail() : null;
        $here = Supplier::query()->publiclyEligible()->matchingDiscovery(array_filter(['category' => $category->slug, 'location' => $location?->slug]));
        $count = $this->counted((clone $here)->count(), $category->name);
        $towns = (clone $here)->join('locations as base', 'base.id', '=', 'suppliers.base_location_id')->where('base.is_active', true)
            ->groupBy('base.name')->selectRaw('base.name AS name, COUNT(*) AS total')->toBase()->get()->sortBy([['total', 'desc'], ['name', 'asc']])->take(6);

        return $this->place('category', $category->name, $category->slug, $count, $towns->map(fn (object $row) => ['name' => $row->name, 'value' => (int) $row->total])->values()->all(),
            $this->photos->usable()->whereHas('supplier', fn ($q) => $q->matchingDiscovery(array_filter(['category' => $category->slug, 'location' => $location?->slug]))), $location?->name);
    }

    private function location(array $filters): array
    {
        $location = Location::query()->active()->where('slug', $filters['location'])->firstOrFail();
        $count = $this->counted(LandingPages::businesses($location), $location->name);

        return $this->place('location', $location->name, $location->slug, $count,
            LandingPages::services($location)->take(6)->map(fn (array $row) => ['name' => $row['name'], 'value' => $row['businesses']])->values()->all(),
            $this->photos->usable()->whereHas('supplier', fn ($q) => $q->matchingDiscovery(['location' => $location->slug])));
    }

    /** @param Builder<PortfolioItem> $photos */
    private function place(string $shape, string $name, string $slug, int $count, array $lines, Builder $photos, ?string $location = null): array
    {
        return [
            'payload' => [
                'shape' => $shape, 'name' => $name, 'slug' => $slug, 'location' => $location, 'count' => $count, 'lines' => $lines,
                'basis' => 'Published suppliers on foreventsPh as of '.LocalDate::now()->format('j F Y').'.',
                // One photo per business, the ones people appreciated most first.
                'photos' => $photos->orderByDesc('appreciations_count')->orderBy('id')->limit(60)->get(['id', 'ulid', 'supplier_id'])->unique('supplier_id')->take(3)->pluck('ulid')->all(),
                'suppliers' => [],
            ],
            'methodology' => $this->method('Published suppliers', 'Public business profiles (suppliers, categories, locations)', [
                'Published and not suspended, with an active service and a service area.',
                'A business counts in every service it offers and every town it serves.',
                'Photos only of businesses whose owner agreed to be shown.',
            ]) + ['record' => [['place' => null, 'name' => $name, 'value' => $count], ...array_map(fn (array $line) => ['place' => null] + $line, $lines)]],
        ];
    }

    private function text(ContentType $type, array $filters): array
    {
        $payload = ['shape' => $type->shape(), 'basis' => null, 'suppliers' => [], 'photos' => []];
        if ($type !== ContentType::Milestone) {
            return ['payload' => $payload, 'methodology' => $this->method('Text', $type === ContentType::EventChecklist ? 'Starter checklist of the event planner' : 'Written text, no recorded figures', [])];
        }
        $figure = $this->statistics->milestone($filters['milestone']);

        return [
            'payload' => ['basis' => 'Recorded on foreventsPh as of '.LocalDate::now()->format('j F Y').'.', 'figure' => ['label' => $figure['label'], 'value' => $figure['value']]] + $payload,
            'methodology' => $this->method($figure['label'], $figure['source'], [$figure['definition']]) + ['record' => [['place' => null, 'name' => $figure['label'], 'value' => $figure['value']]]],
        ];
    }

    private function counted(int $count, string $name): int
    {
        return $count > 0 ? $count : throw ContentRankings::notEnough("No published supplier for {$name} yet, so there is nothing to show.");
    }

    private function method(string $metric, string $source, array $rules): array
    {
        return ['metric' => $metric, 'period' => null, 'source' => $source, 'rules' => $rules, 'generated_at' => now()->toIso8601String()];
    }
}
