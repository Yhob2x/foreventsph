<?php

namespace App\Http\Controllers\Api\EventPlans;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\EventPlans\PublishEventPlanRequest;
use App\Http\Resources\EventPlans\EventPlanResource;
use App\Models\EventPlan;
use App\Services\EventPlans\EventPlanPublicationService;
use App\Services\EventPlans\EventPlanSnapshot;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/** Publishing (WP-6.1): the owner previews exactly what would be shared, agrees, and can take it back. */
class EventPlanPublicationController extends Controller
{
    public function __construct(private readonly EventPlanPublicationService $publications) {}

    public function show(EventPlan $plan): JsonResponse
    {
        Gate::authorize('own', $plan);

        return $this->state($plan);
    }

    /** Built by the same code that publishes; nothing is saved. */
    public function preview(PublishEventPlanRequest $request, EventPlan $plan, EventPlanSnapshot $snapshots): JsonResponse
    {
        $snapshot = $snapshots->make($plan, $request->validated());
        $this->publications->refuseContactDetails($snapshot); // said before the owner reads and agrees

        return response()->json(['data' => [
            'preview_key' => EventPlanSnapshot::key($snapshot),
            'title' => $snapshot['title'],
            'creator_name' => $snapshot['creator_name'],
            'event_type' => ['slug' => $plan->eventType->slug, 'name' => $plan->eventType->name],
            'location' => $plan->location === null ? null : ['slug' => $plan->location->slug, 'name' => $plan->location->name],
        ] + $snapshots->present($snapshot, $request)]);
    }

    public function store(PublishEventPlanRequest $request, EventPlan $plan): JsonResponse
    {
        $this->publications->publish($plan, $request->user(), $request->validated());

        return $this->state($plan);
    }

    public function destroy(Request $request, EventPlan $plan): JsonResponse
    {
        Gate::authorize('own', $plan);
        $this->publications->unpublish($plan, $request->user());

        return $this->state($plan);
    }

    private function state(EventPlan $plan): JsonResponse
    {
        return response()->json(['data' => EventPlanResource::publication($plan)]);
    }
}
