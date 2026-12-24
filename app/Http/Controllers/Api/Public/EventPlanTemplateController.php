<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Api\EventPlans\EventPlanController;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\EventPlans\SaveEventPlanRequest;
use App\Http\Resources\Public\PublicEventPlanResource;
use App\Models\EventPlanTemplate;
use App\Models\Location;
use App\Services\EventPlans\CopyEventPlanTemplateService;
use App\Support\Analytics\VisitorCounter;
use App\Support\LocalDate;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Published plans (WP-6.1): Discover Event Plans, one plan, its view count, and "Use this plan". */
class EventPlanTemplateController extends Controller
{
    /** Plans of one creator that keep their normal place; the rest follow after everyone else's (§I fairness). */
    public const PER_CREATOR = 2;

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'event_type' => ['nullable', 'string', 'max:160'],
            'location' => ['nullable', 'string', 'max:160'],
            'max_budget' => ['nullable', 'numeric', 'min:0', 'max:9999999999.99'],
            'min_guests' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'max_guests' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'sort' => ['nullable', Rule::in(['newest', 'most_copied'])],
            'page' => ['nullable', 'integer', 'min:1', 'max:1000'],
        ]);
        $order = ($filters['sort'] ?? 'newest') === 'most_copied' ? 'copies_count DESC, published_at DESC, id DESC' : 'published_at DESC, id DESC';

        $matching = EventPlanTemplate::query()->listed()
            ->select('event_plan_templates.*')
            ->selectRaw("ROW_NUMBER() OVER (PARTITION BY owner_user_id ORDER BY {$order}) AS creator_rank");
        if (isset($filters['event_type'])) {
            $matching->whereHas('eventType', fn ($q) => $q->where('slug', $filters['event_type']));
        }
        if (isset($filters['location'])) {
            // A province includes its towns.
            $place = Location::query()->active()->where('slug', $filters['location'])->first();
            $matching->whereIn('location_id', $place === null ? [] : [$place->id, ...$place->children()->pluck('id')]);
        }
        if (isset($filters['max_budget'])) {
            $matching->where('budget_total', '<=', $filters['max_budget']);
        }
        if (isset($filters['min_guests'])) {
            $matching->where('guest_count', '>=', $filters['min_guests']);
        }
        if (isset($filters['max_guests'])) {
            $matching->where('guest_count', '<=', $filters['max_guests']);
        }
        foreach (array_slice(preg_split('/\s+/', trim($filters['q'] ?? ''), -1, PREG_SPLIT_NO_EMPTY), 0, 6) as $word) {
            $like = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $word).'%';
            $matching->where(fn ($q) => $q->whereRaw("title LIKE ? ESCAPE '!'", [$like])->orWhereRaw("theme LIKE ? ESCAPE '!'", [$like]));
        }

        $page = EventPlanTemplate::query()->fromSub($matching, 'event_plan_templates')
            ->orderByRaw('CASE WHEN creator_rank <= '.self::PER_CREATOR.' THEN 0 ELSE 1 END')->orderByRaw($order)
            ->with(['eventType', 'location'])->paginate(12);

        return response()->json([
            'data' => PublicEventPlanResource::cards($page->getCollection()),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    public function show(string $slug): PublicEventPlanResource
    {
        return PublicEventPlanResource::make($this->viewable($slug)->load(['eventType', 'location', 'liveVersion']));
    }

    /** At most one view per visitor, plan and day; crawlers, admins and the creator are not counted. */
    public function view(Request $request, string $slug): Response
    {
        $template = $this->viewable($slug);
        $user = $request->user('sanctum');
        if (VisitorCounter::isBot($request) || ($user && ($user->isAdmin() || $user->id === $template->owner_user_id))) {
            return response()->noContent();
        }
        $today = LocalDate::today();
        DB::transaction(function () use ($template, $request, $user, $today): void {
            $inserted = DB::table('event_plan_template_views')->insertOrIgnore([
                'event_plan_template_id' => $template->id, 'visitor_hash' => VisitorCounter::hash($request, $user, $today), 'viewed_on' => $today, 'created_at' => now(),
            ]);
            if ($inserted === 1) {
                EventPlanTemplate::query()->whereKey($template->id)->toBase()->increment('views_count'); // toBase: a visit is not an update
                DB::table('event_plan_template_daily_views')->upsert(
                    ['event_plan_template_id' => $template->id, 'viewed_on' => $today, 'views' => 1],
                    ['event_plan_template_id', 'viewed_on'],
                    ['views' => DB::raw('views + 1')],
                );
            }
        });

        return response()->noContent();
    }

    public function copy(Request $request, string $slug, CopyEventPlanTemplateService $copies): JsonResponse
    {
        $data = $request->validate([
            'request_key' => ['required', 'uuid'],
            'title' => ['required', 'string', 'min:2', 'max:150'],
        ] + SaveEventPlanRequest::eventRules(), SaveEventPlanRequest::texts());
        $plan = $copies->copy($slug, $request->user(), $data);

        return EventPlanController::payload($plan)->response()->setStatusCode($plan->wasRecentlyCreated ? 201 : 200);
    }

    private function viewable(string $slug): EventPlanTemplate
    {
        return EventPlanTemplate::query()->viewable()->where('slug', $slug)->firstOrFail();
    }
}
