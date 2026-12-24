<?php

namespace App\Http\Controllers\Api\EventPlans;

use App\Enums\EventPlanGuestReply;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\EventPlans\SaveEventPlanGuestRequest;
use App\Models\EventPlan;
use App\Models\EventPlanGuest;
use App\Services\EventPlans\EventPlanGuestService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * The guest list of a plan (WP-6.4), for the people who may change the plan. Viewers get totals with the plan only. Every
 * change answers with the new totals.
 */
class EventPlanGuestController extends Controller
{
    public function __construct(private readonly EventPlanGuestService $guests) {}

    public function index(Request $request, EventPlan $plan): JsonResponse
    {
        Gate::authorize('edit', $plan);
        $filters = $request->validate([
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'reply' => ['sometimes', 'nullable', Rule::enum(EventPlanGuestReply::class)],
            'group' => ['sometimes', 'nullable', 'string', 'max:60'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);
        $page = $plan->guests()
            ->when($filters['q'] ?? null, function ($q, string $text): void {
                $like = '%'.addcslashes($text, '%_\\').'%';
                $q->where(fn ($any) => $any->whereLike('name', $like)->orWhereLike('group_name', $like)->orWhereLike('table_name', $like));
            })
            ->when($filters['reply'] ?? null, fn ($q, string $reply) => $q->where('reply', $reply))
            ->when($filters['group'] ?? null, fn ($q, string $group) => $q->where('group_name', $group))
            ->paginate(50);

        return response()->json([
            'data' => array_map(self::present(...), $page->items()),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total(), 'max' => EventPlanGuestService::MAX_GUESTS],
            'groups' => $plan->guests()->reorder('group_name')->whereNotNull('group_name')->distinct()->pluck('group_name'),
        ]);
    }

    public function store(SaveEventPlanGuestRequest $request, EventPlan $plan): JsonResponse
    {
        return response()->json(['data' => self::present($this->guests->add($plan, $request->user(), $request->validated())), 'totals' => EventPlanGuestService::totals($plan)], 201);
    }

    public function update(SaveEventPlanGuestRequest $request, EventPlan $plan, string $guest): JsonResponse
    {
        return response()->json(['data' => self::present($this->guests->update($plan, $guest, $request->validated())), 'totals' => EventPlanGuestService::totals($plan)]);
    }

    public function destroy(Request $request, EventPlan $plan, string $guest): JsonResponse
    {
        Gate::authorize('edit', $plan);
        $this->guests->remove($plan, $request->user(), $guest);

        return response()->json(['totals' => EventPlanGuestService::totals($plan)]);
    }

    public function clear(Request $request, EventPlan $plan): JsonResponse
    {
        Gate::authorize('edit', $plan);
        $this->guests->clear($plan, $request->user());

        return response()->json(['totals' => EventPlanGuestService::totals($plan)]);
    }

    public function import(Request $request, EventPlan $plan): JsonResponse
    {
        Gate::authorize('edit', $plan);
        $request->validate(['file' => ['required', 'file', 'max:1024', 'extensions:csv,txt']], [
            'file.max' => 'The file can be up to 1 MB.',
            'file' => 'Choose a CSV file. In Excel or Google Sheets, save or download the list as CSV.',
        ]);

        return response()->json(['data' => $this->guests->import($plan, $request->user(), $request->file('file')->get()), 'totals' => EventPlanGuestService::totals($plan)], 201);
    }

    /** @return array<string, mixed> */
    private static function present(EventPlanGuest $guest): array
    {
        return [
            'id' => $guest->ulid,
            'name' => $guest->name,
            'group_name' => $guest->group_name,
            'seats' => $guest->seats,
            'reply' => $guest->reply->value,
            'dietary' => $guest->dietary,
            'table_name' => $guest->table_name,
            'notes' => $guest->notes,
            'attended_at' => $guest->attended_at?->toIso8601String(),
        ];
    }
}
