<?php

namespace App\Http\Controllers\Api\EventPlans;

use App\Enums\EventPlanSupplierStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\EventPlans\SaveEventPlanItemRequest;
use App\Http\Requests\Api\EventPlans\SaveEventPlanRequest;
use App\Http\Resources\EventPlans\EventPlanResource;
use App\Models\EventPlan;
use App\Models\EventPlanInspiration;
use App\Models\SupplierCategory;
use App\Services\EventPlans\EventPlanPublicationService;
use App\Services\EventPlans\EventPlanService;
use App\Services\EventPlans\EventPlanSnapshot;
use App\Services\EventPlans\PlanRecommendationService;
use App\Support\LocalDate;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * Private event plans (WP-6.1). Every action asks EventPlanPolicy, here or in its form request; a plan someone is not in is a 404. Each change
 * answers with the whole plan, so totals and dates on screen always match what was saved.
 */
class EventPlanController extends Controller
{
    public function __construct(private readonly EventPlanService $plans) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $forClients = (bool) ($request->validate(['clients' => ['sometimes', 'boolean']])['clients'] ?? false);
        $clients = EventPlan::query()->visibleTo($user)->forClientsOf($user);
        $page = EventPlan::query()->visibleTo($user)->with(['eventType', 'location', 'owner', 'organizer', 'members', 'tasks', 'template', 'inspirations'])
            // Client events can be asked for alone, the next event first: coming, without a date, past.
            ->when($forClients,
                fn ($q) => $q->forClientsOf($user)->orderByRaw('CASE WHEN event_date >= ? THEN 0 WHEN event_date IS NULL THEN 1 ELSE 2 END', [LocalDate::today()])->orderBy('event_date'),
                fn ($q) => $q->orderByDesc('updated_at'))
            ->orderByDesc('id')->paginate(20);

        $photos = EventPlanSnapshot::photos($page->getCollection()->flatMap->inspirations->pluck('portfolio_item_id')->filter()->unique()->all());

        return response()->json([
            // The cover is the first photo in the plan that is still public, as on the plan's own page.
            'data' => $page->getCollection()->map(fn (EventPlan $plan) => EventPlanResource::summary($plan, $plan->roleOf($user)) + [
                'cover' => $plan->inspirations->map(fn (EventPlanInspiration $entry) => $photos->get($entry->portfolio_item_id))->first(fn (?array $photo) => $photo !== null),
            ])->all(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total(), 'max' => EventPlanService::MAX_PLANS, 'clients' => $clients->count()],
        ]);
    }

    public function store(SaveEventPlanRequest $request): JsonResponse
    {
        $plan = $this->plans->create($request->user(), $request->validated());

        return self::payload($plan)->response()->setStatusCode($plan->wasRecentlyCreated ? 201 : 200);
    }

    public function show(EventPlan $plan): EventPlanResource
    {
        Gate::authorize('view', $plan);

        return self::payload($plan);
    }

    public function update(SaveEventPlanRequest $request, EventPlan $plan): EventPlanResource
    {
        $this->plans->update($plan, $request->user(), $request->validated());

        return self::payload($plan);
    }

    public function destroy(Request $request, EventPlan $plan, EventPlanPublicationService $publications): Response
    {
        Gate::authorize('own', $plan);
        $this->plans->delete($plan, $request->user(), $publications);

        return response()->noContent();
    }

    public function storeItem(SaveEventPlanItemRequest $request, EventPlan $plan, string $list): JsonResponse
    {
        $this->plans->addItem($plan, $request->user(), $list, $request->validated());

        return self::payload($plan)->response()->setStatusCode(201);
    }

    public function updateItem(SaveEventPlanItemRequest $request, EventPlan $plan, string $list, string $item): EventPlanResource
    {
        $this->plans->updateItem($plan, $request->user(), $list, $item, $request->validated());

        return self::payload($plan);
    }

    public function destroyItem(Request $request, EventPlan $plan, string $list, string $item): EventPlanResource
    {
        Gate::authorize('edit', $plan);
        $this->plans->removeItem($plan, $request->user(), $list, $item);

        return self::payload($plan);
    }

    public function reorder(Request $request, EventPlan $plan, string $list): EventPlanResource
    {
        Gate::authorize('edit', $plan);
        $data = $request->validate(['ids' => ['required', 'array', 'max:200'], 'ids.*' => ['required', 'string', 'distinct', 'max:26']]);
        $this->plans->reorder($plan, $list, $data['ids']);

        return self::payload($plan);
    }

    public function storeSupplier(Request $request, EventPlan $plan): JsonResponse
    {
        Gate::authorize('edit', $plan);
        $data = $request->validate([
            'supplier' => ['required', 'string', 'max:160'],
            'category' => ['nullable', 'string', 'max:160'],
            'replaces' => ['nullable', 'string', 'max:26'],
        ]);
        $this->plans->addSupplier($plan, $request->user(), $data['supplier'], $data['category'] ?? null, $data['replaces'] ?? null);

        return self::payload($plan)->response()->setStatusCode(201);
    }

    public function updateSupplier(Request $request, EventPlan $plan, string $supplier): EventPlanResource
    {
        Gate::authorize('edit', $plan);
        $this->plans->updateSupplier($plan, $request->user(), $supplier, $request->validate([
            'status' => ['sometimes', Rule::enum(EventPlanSupplierStatus::class)],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]));

        return self::payload($plan);
    }

    public function destroySupplier(Request $request, EventPlan $plan, string $supplier): EventPlanResource
    {
        Gate::authorize('edit', $plan);
        $this->plans->removeSupplier($plan, $request->user(), $supplier);

        return self::payload($plan);
    }

    /** With a category: a page of suppliers for it. Without: up to three for each of the first services still open. */
    public function recommendations(Request $request, EventPlan $plan, PlanRecommendationService $recommendations): JsonResponse
    {
        Gate::authorize('view', $plan);
        $data = $request->validate([
            'category' => ['nullable', 'string', Rule::exists('supplier_categories', 'slug')->where('is_active', true)],
            'page' => ['nullable', 'integer', 'min:1', 'max:20'],
        ]);
        $open = $recommendations->openCategories($plan);
        $single = isset($data['category']);
        $categories = $single ? SupplierCategory::query()->where('slug', $data['category'])->get() : $open->take(4);
        $size = $single ? 6 : 3;

        $groups = $categories->map(fn (SupplierCategory $category) => ['category' => $category]
            + $recommendations->forCategory($plan, $category, $request->user(), $size, (((int) ($data['page'] ?? 1)) - 1) * $size));
        $cards = EventPlanSnapshot::supplierCards($groups->flatMap(fn (array $g) => $g['suggestions']->pluck('supplier_id')->concat($g['sponsored']->pluck('supplier_id')))->unique()->all(), $request);

        return response()->json([
            'data' => $groups->map(fn (array $group) => [
                'category' => EventPlanResource::category($group['category']),
                'suggestions' => $group['suggestions']->map(fn (array $row) => ['score' => $row['score'], 'reasons' => $row['reasons'], 'supplier' => $cards[$row['supplier_id']]])->all(),
                'more' => $group['more'],
                'sponsored' => $group['sponsored']->map(fn (array $row) => ['label' => $row['label'], 'supplier' => $cards[$row['supplier_id']]])->all(),
            ])->values()->all(),
            'open_categories' => $open->map(fn (SupplierCategory $category) => EventPlanResource::category($category))->all(),
        ]);
    }

    public static function payload(EventPlan $plan): EventPlanResource
    {
        return EventPlanResource::make(EventPlan::query()->with(EventPlanResource::WITH)->findOrFail($plan->id));
    }
}
