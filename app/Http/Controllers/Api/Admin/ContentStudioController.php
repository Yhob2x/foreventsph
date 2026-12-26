<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\CaptionStyle;
use App\Enums\ContentCategory;
use App\Enums\ContentLayout;
use App\Enums\ContentMetric;
use App\Enums\ContentStatus;
use App\Enums\ContentType;
use App\Enums\PromoRatio;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ContentStudio\ContentDataRequest;
use App\Http\Resources\ContentStudio\GeneratedContentResource;
use App\Models\EventType;
use App\Models\GeneratedContent;
use App\Models\Location;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Services\ContentStudio\ContentDataService;
use App\Services\ContentStudio\ContentPhotos;
use App\Services\ContentStudio\ContentRankings;
use App\Services\ContentStudio\ContentStatistics;
use App\Support\ContentStudio\ContentDesign;
use App\Support\ContentStudio\ContentPeriod;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** The Content Studio's dashboard, its choices, and the data behind a post before it is made (WP-9.19). Every route needs `content-studio.manage`. */
class ContentStudioController extends Controller
{
    public function overview(Request $request): JsonResponse
    {
        $counts = GeneratedContent::query()->toBase()->selectRaw('status, COUNT(*) AS total')->groupBy('status')->pluck('total', 'status');
        $of = fn (ContentStatus ...$statuses) => array_sum(array_map(fn (ContentStatus $status) => (int) ($counts[$status->value] ?? 0), $statuses));

        // Posts that are out, or ready to go, with a business that withdrew since.
        $live = GeneratedContent::query()->whereIn('status', ContentStatus::FROZEN)->get(['id', 'ulid', 'title', 'status', 'supplier_ulids']);
        $named = $live->pluck('supplier_ulids')->flatten()->filter()->unique()->values();
        $agreed = Supplier::query()->promotable()->whereIn('ulid', $named)->pluck('ulid')->all();

        return response()->json(['data' => [
            'counts' => [
                'total' => (int) $counts->sum(), 'drafts' => $of(ContentStatus::Generated, ContentStatus::Draft), 'in_review' => $of(ContentStatus::InReview),
                'ready' => $of(ContentStatus::Approved), 'scheduled' => $of(ContentStatus::Scheduled), 'published' => $of(ContentStatus::Published), 'archived' => $of(ContentStatus::Archived),
            ],
            'last_generated_at' => GeneratedContent::query()->latest('id')->first(['id', 'created_at'])?->created_at?->toISOString(),
            'recent' => GeneratedContentResource::collection(GeneratedContent::query()->where('status', '!=', ContentStatus::Archived)->with('author')->latest('id')->limit(8)->get())->resolve($request),
            'attention' => $live->filter(fn (GeneratedContent $content) => array_diff($content->supplier_ulids ?? [], $agreed) !== [])
                ->map(fn (GeneratedContent $content) => ['id' => $content->ulid, 'title' => $content->title, 'status' => $content->status->value])->values(),
            // So an admin sees why a ranking may have too few businesses.
            'businesses' => ['published' => Supplier::query()->publiclyEligible()->count(), 'agreed' => Supplier::query()->promotable()->count()],
        ]]);
    }

    /** Everything the guided steps and the editor can choose from. */
    public function options(): JsonResponse
    {
        return response()->json(['data' => [
            'categories' => array_map(fn (ContentCategory $item) => ['key' => $item->value, 'label' => $item->label(), 'description' => $item->description()], ContentCategory::cases()),
            'types' => array_map(fn (ContentType $item) => [
                'key' => $item->value, 'label' => $item->label(), 'category' => $item->category()->value, 'shape' => $item->shape(), 'filters' => $item->filters(), 'starts_empty' => $item->startsEmpty(),
                'metrics' => array_map(fn (ContentMetric $metric) => ['key' => $metric->value, 'label' => $metric->label(), 'help' => $metric->calculation()], $item->metrics()),
            ], ContentType::cases()),
            'layouts' => array_map(fn (ContentLayout $item) => [
                'key' => $item->value, 'shapes' => $item->shapes(), 'ratios' => array_map(fn (PromoRatio $ratio) => $ratio->value, $item->ratios()), 'photos' => $item->photos(), 'fields' => $item->fields(),
                'sections' => array_map(fn (string $key, string $label) => ['key' => $key, 'label' => $label], array_keys($item->sections()), $item->sections()),
            ], ContentLayout::cases()),
            'ratios' => array_map(fn (PromoRatio $item) => ['key' => $item->value, 'width' => $item->size()[0], 'height' => $item->size()[1]], PromoRatio::cases()),
            'palettes' => array_map(fn (string $key, array $item) => ['key' => $key, 'label' => $item['label'], 'paper' => $item['paper'], 'ink' => $item['ink'], 'accent' => $item['accent']], array_keys(ContentDesign::PALETTES), ContentDesign::PALETTES),
            'typography' => array_map(fn (string $key, string $label) => ['key' => $key, 'label' => $label], array_keys(ContentDesign::TYPOGRAPHY), ContentDesign::TYPOGRAPHY),
            'caption_styles' => array_map(fn (CaptionStyle $item) => ['key' => $item->value, 'label' => $item->label()], CaptionStyle::cases()),
            'limits' => ContentDesign::LIMITS + ['points' => ContentDesign::MAX_POINTS, 'point_length' => ContentDesign::POINT_LENGTH],
            'sizes' => ['min' => ContentRankings::MIN_SIZE, 'max' => ContentRankings::MAX_SIZE],
            'milestones' => array_map(fn (string $key) => ['key' => $key, 'label' => Str::ucfirst($key)], ContentStatistics::MILESTONES),
            'locations' => Location::query()->active()->orderBy('sort_order')->orderBy('name')->get(['slug', 'name']),
            'supplier_categories' => SupplierCategory::query()->active()->orderBy('sort_order')->orderBy('name')->get(['slug', 'name']),
            'event_types' => EventType::query()->where('is_active', true)->orderBy('sort_order')->orderBy('name')->get(['slug', 'name']),
        ]]);
    }

    /** What a post would show, and how it is calculated, before anything is saved. */
    public function data(ContentDataRequest $request, ContentDataService $data): JsonResponse
    {
        ['payload' => $payload, 'methodology' => $methodology] = $data->build($request->type(), $request->filters());

        return response()->json(['data' => ['facts' => $payload, 'methodology' => $methodology]]);
    }

    /** Businesses that agreed to be shown, with their public albums and services when asked for. */
    public function suppliers(Request $request, ContentDataService $data): JsonResponse
    {
        $input = $request->validate([
            'type' => ['required', Rule::enum(ContentType::class)], 'q' => ['nullable', 'string', 'max:100'], 'id' => ['nullable', 'string', 'size:26'],
            'period' => ['nullable', Rule::in(ContentPeriod::PRESETS)], 'from' => ['nullable', 'required_if:period,custom', 'date_format:Y-m-d'], 'to' => ['nullable', 'required_if:period,custom', 'date_format:Y-m-d'],
        ]);
        $type = ContentType::from($input['type']);
        $text = trim($input['q'] ?? '');
        $suppliers = $data->candidates($type, Arr::only($input, ['period', 'from', 'to']))
            ->when($input['id'] ?? null, fn (Builder $q, string $id) => $q->where('suppliers.ulid', $id))
            // "!" escapes, so % and _ in a search are plain text on MySQL and SQLite alike.
            ->when($text !== '', fn (Builder $q) => $q->whereRaw("suppliers.name like ? escape '!'", ['%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $text).'%']))
            ->with(['baseLocation', 'categories' => fn ($q) => $q->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order')])
            ->when($type === ContentType::FeaturedPortfolio, fn (Builder $q) => $q->with(['portfolioAlbums' => fn ($album) => $album->where('visibility', 'visible')->whereHas('items', fn ($item) => $item->publicWork())]))
            ->when($type === ContentType::FeaturedService, fn (Builder $q) => $q->with(['services' => fn ($service) => $service->where('is_active', true)]))
            ->orderBy('suppliers.name')->orderBy('suppliers.id')->limit(20)->get();

        return response()->json(['data' => $suppliers->map(fn (Supplier $supplier) => Arr::only(ContentRankings::supplier($supplier), ['name', 'category', 'town']) + ['id' => $supplier->ulid]
            + ($type === ContentType::FeaturedPortfolio ? ['albums' => $supplier->portfolioAlbums->map(fn ($album) => ['id' => $album->ulid, 'title' => $album->title])->values()] : [])
            + ($type === ContentType::FeaturedService ? ['services' => $supplier->services->map(fn ($service) => ['id' => $service->ulid, 'title' => $service->name])->values()] : []))]);
    }

    /** Photos that may be used in this post, newest work first. */
    public function photos(Request $request, GeneratedContent $content, ContentPhotos $photos): JsonResponse
    {
        $input = $request->validate(['q' => ['nullable', 'string', 'max:100']]);
        $text = trim($input['q'] ?? '');
        $page = $photos->for($content->type, $content->snapshot->payload, $content->filters)
            ->when($text !== '', fn (Builder $q) => $q->whereHas('supplier', fn (Builder $s) => $s->whereRaw("name like ? escape '!'", ['%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $text).'%'])))
            ->with(['mediaAsset', 'supplier', 'album'])->orderByDesc('id')->paginate(24);

        return response()->json([
            'data' => $page->getCollection()->filter(fn (PortfolioItem $item) => ContentPhotos::path($item->mediaAsset, 'card') !== null)
                ->map(ContentPhotos::card(...))->values(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
        ]);
    }
}
