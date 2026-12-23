<?php

namespace App\Http\Controllers\Api\Admin;

use App\Actions\Taxonomy\UniqueSlug;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreEventTypeRequest;
use App\Http\Requests\Admin\UpdateEventTypeRequest;
use App\Http\Resources\Taxonomy\AdminEventTypeResource;
use App\Models\EventType;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/** Admin event type management (M13). Every change is audited. */
class EventTypeController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function index(): AnonymousResourceCollection
    {
        $eventTypes = EventType::query()->withCount('suppliers')->orderBy('sort_order')->orderBy('name')->get();

        return AdminEventTypeResource::collection($eventTypes);
    }

    public function store(StoreEventTypeRequest $request): JsonResponse
    {
        $data = $request->validated();
        $data['slug'] ??= UniqueSlug::for(EventType::class, $data['name']);

        $eventType = DB::transaction(function () use ($data, $request) {
            $eventType = EventType::create($data);
            $eventType->refresh(); // load database defaults (is_active, sort_order)
            $this->audit->record('taxonomy.event_type.created', $request->user(), $eventType, changes: ['after' => $eventType->only(array_keys($data))]);

            return $eventType;
        });

        return (new AdminEventTypeResource($eventType->loadCount('suppliers')))->response()->setStatusCode(201);
    }

    public function update(UpdateEventTypeRequest $request, EventType $eventType): AdminEventTypeResource
    {
        DB::transaction(function () use ($request, $eventType) {
            $before = $eventType->only(array_keys($request->validated()));
            $eventType->update($request->validated());

            if ($eventType->wasChanged()) {
                $changed = array_values(array_intersect(array_keys($eventType->getChanges()), array_keys($request->validated())));
                $this->audit->record('taxonomy.event_type.updated', $request->user(), $eventType, changes: [
                    'before' => array_intersect_key($before, array_flip($changed)),
                    'after' => $eventType->only($changed),
                ]);
            }
        });

        return new AdminEventTypeResource($eventType->loadCount('suppliers'));
    }

    /** Hard delete only while nothing uses the event type; otherwise 409 TAXONOMY_IN_USE. */
    public function destroy(Request $request, EventType $eventType): Response
    {
        $inUse = $eventType->suppliers()->count();
        if ($inUse > 0) {
            throw ApiException::taxonomyInUse($inUse);
        }

        // Customer requests, inquiries and deleted businesses can still point at it; the foreign keys decide.
        try {
            DB::transaction(function () use ($request, $eventType) {
                $this->audit->record('taxonomy.event_type.deleted', $request->user(), $eventType, changes: ['before' => $eventType->only(['slug', 'name'])]);
                $eventType->delete();
            });
        } catch (QueryException $exception) {
            throw $exception->getCode() === '23000' ? ApiException::taxonomyInUse(0) : $exception;
        }

        return response()->noContent();
    }
}
