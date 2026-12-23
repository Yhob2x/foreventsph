<?php

namespace App\Http\Controllers\Api\Admin;

use App\Actions\Taxonomy\UniqueSlug;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\PromoCollectionRequest;
use App\Http\Resources\Promo\AdminPromoCollectionResource;
use App\Models\PromoCollection;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/** Named groups in the Promo Studio library (WP-2.15). Every change is audited. */
class PromoCollectionController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function index(): AnonymousResourceCollection
    {
        return AdminPromoCollectionResource::collection(PromoCollection::query()->withCount('templates')->orderBy('sort_order')->orderBy('name')->get());
    }

    public function store(PromoCollectionRequest $request): JsonResponse
    {
        $data = [...$request->validated(), 'slug' => UniqueSlug::for(PromoCollection::class, $request->validated('name'), 100)];
        $collection = DB::transaction(function () use ($data, $request) {
            $collection = PromoCollection::create($data);
            $collection->refresh(); // load database defaults (is_active, sort_order)
            $this->audit->record('promo.collection.created', $request->user(), $collection, changes: ['after' => $collection->only(array_keys($data))]);

            return $collection;
        });

        return (new AdminPromoCollectionResource($collection->loadCount('templates')))->response()->setStatusCode(201);
    }

    /** The slug stays as it was created. */
    public function update(PromoCollectionRequest $request, PromoCollection $collection): AdminPromoCollectionResource
    {
        DB::transaction(function () use ($request, $collection) {
            $data = $request->validated();
            $before = $collection->only(array_keys($data));
            $collection->update($data);
            $changed = array_values(array_intersect(array_keys($collection->getChanges()), array_keys($data)));
            if ($changed !== []) {
                $this->audit->record('promo.collection.updated', $request->user(), $collection, changes: [
                    'before' => array_intersect_key($before, array_flip($changed)),
                    'after' => $collection->only($changed),
                ]);
            }
        });

        return new AdminPromoCollectionResource($collection->loadCount('templates'));
    }

    /** Only while empty: the foreign key would silently take its templates out of the collection. */
    public function destroy(Request $request, PromoCollection $collection): Response
    {
        DB::transaction(function () use ($request, $collection) {
            // The lock stops a template from joining the collection between the count and the deletion.
            PromoCollection::query()->lockForUpdate()->findOrFail($collection->id);
            $count = $collection->templates()->count();
            if ($count > 0) {
                throw new ApiException(409, 'COLLECTION_IN_USE', 'This collection still has templates. Move them to another collection first.', ['templates_count' => $count]);
            }
            $this->audit->record('promo.collection.deleted', $request->user(), $collection, changes: ['before' => $collection->only(['slug', 'name'])]);
            $collection->delete();
        });

        return response()->noContent();
    }
}
