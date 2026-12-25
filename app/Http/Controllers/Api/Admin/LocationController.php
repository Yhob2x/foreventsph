<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\LocationType;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateLocationRequest;
use App\Http\Resources\Taxonomy\AdminLocationResource;
use App\Jobs\ApplyServiceAreaCaps;
use App\Models\Location;
use App\Services\Analytics\TownReadiness;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Admin location activation (M13). Places come only from the PSGC import; admins activate
 * them as the service expands from Kabankalan City across Negros.
 */
class LocationController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'type' => ['sometimes', Rule::enum(LocationType::class)],
            'active' => ['sometimes', 'boolean'],
            'q' => ['sometimes', 'string', 'max:100'],
        ]);

        $query = Location::query()->with('parent')->withCount(['suppliers', 'suppliersOnlyHere'])->orderBy('type')->orderBy('name');

        if (isset($filters['type'])) {
            $query->where('type', $filters['type']);
        }
        if (isset($filters['active'])) {
            $query->where('is_active', filter_var($filters['active'], FILTER_VALIDATE_BOOL));
        }
        if (isset($filters['q'])) {
            $query->where('name', 'like', '%'.addcslashes($filters['q'], '%_\\').'%');
        }

        return AdminLocationResource::collection($query->get());
    }

    /** The figures behind opening another town, and closed towns people look for (WP-5.5). */
    public function readiness(): JsonResponse
    {
        return response()->json(['data' => ['gate' => TownReadiness::gate(), 'demand' => TownReadiness::demand()]]);
    }

    public function update(UpdateLocationRequest $request, Location $location): AdminLocationResource
    {
        DB::transaction(function () use ($request, $location) {
            $data = $request->safe()->only(['is_active', 'sort_order']);
            $before = $location->only(array_keys($data));
            $location->update($data);

            if ($location->wasChanged()) {
                $changed = array_values(array_intersect(array_keys($location->getChanges()), array_keys($data)));
                $this->audit->record('taxonomy.location.updated', $request->user(), $location, reason: $request->gate === null ? null : trim((string) $request->validated('reason')), changes: [
                    'before' => array_intersect_key($before, array_flip($changed)),
                    'after' => $location->only($changed),
                ] + ($request->gate === null ? [] : ['gate' => $request->gate]));
            }
        });
        if ($location->wasChanged('is_active')) {
            ApplyServiceAreaCaps::dispatch($location->id);
        }

        return new AdminLocationResource($location->load('parent')->loadCount(['suppliers', 'suppliersOnlyHere']));
    }
}
