<?php

namespace App\Http\Controllers\Api\Taxonomy;

use App\Enums\LocationType;
use App\Http\Controllers\Controller;
use App\Http\Resources\Taxonomy\LocationResource;
use App\Models\Location;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

/** Public locations (M04): only active places; Kabankalan City first, then Negros-wide. */
class LocationController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'type' => ['sometimes', Rule::enum(LocationType::class)],
            'parent' => ['sometimes', 'string', 'max:160'],
        ]);

        $query = Location::query()->active()->with('parent')->orderBy('sort_order')->orderBy('name');

        if (isset($filters['type'])) {
            $query->where('type', $filters['type']);
        }

        if (isset($filters['parent'])) {
            $parent = Location::query()->active()->where('slug', $filters['parent'])->first();
            $query->where('parent_id', $parent?->id ?? 0);
        }

        return LocationResource::collection($query->get());
    }

    public function show(Location $location): LocationResource
    {
        abort_unless($location->is_active, 404);

        return new LocationResource($location->load('parent'));
    }
}
