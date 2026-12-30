<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreEventRequestRequest;
use App\Http\Resources\MyEventRequestResource;
use App\Models\EventRequest;
use App\Services\EventRequests\EventRequestService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * The signed-in customer's event requests (WP-2.5). Own rows only: another customer's request is a 404.
 * Matched suppliers get a lead without the customer's contact (WP-3.1, §8.5).
 */
class MyEventRequestController extends Controller
{
    private const WITH = ['eventType', 'location', 'categories', 'knownLeads', 'alsoFits'];

    public function __construct(private readonly EventRequestService $requests) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        // `plan`: only the requests this person sent from that event plan (WP-6.6). Others in the plan never see them.
        $plan = $request->validate(['plan' => ['sometimes', 'string', 'max:26']])['plan'] ?? null;

        return MyEventRequestResource::collection(
            $request->user()->eventRequests()->with(self::WITH)
                ->when($plan, fn ($q) => $q->whereHas('eventPlan', fn ($p) => $p->where('ulid', $plan)))->latest()->orderByDesc('id')->paginate(20),
        );
    }

    public function show(Request $request, string $ulid): MyEventRequestResource
    {
        return MyEventRequestResource::make($this->own($request, $ulid));
    }

    public function store(StoreEventRequestRequest $request): JsonResponse
    {
        $eventRequest = $this->requests->submit($request->user(), $request->validated());

        return MyEventRequestResource::make($eventRequest->load(self::WITH))->response()->setStatusCode($eventRequest->wasRecentlyCreated ? 201 : 200);
    }

    public function cancel(Request $request, string $ulid): MyEventRequestResource
    {
        return MyEventRequestResource::make($this->requests->cancel($this->own($request, $ulid), $request->user())->load(self::WITH));
    }

    public function closeApplications(Request $request, string $ulid): MyEventRequestResource
    {
        return MyEventRequestResource::make($this->requests->closeApplications($this->own($request, $ulid), $request->user())->load(self::WITH));
    }

    private function own(Request $request, string $ulid): EventRequest
    {
        return $request->user()->eventRequests()->where('ulid', $ulid)->with(self::WITH)->firstOrFail();
    }
}
