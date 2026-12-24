<?php

namespace App\Http\Controllers\Api\Admin;

use App\Actions\Taxonomy\UniqueSlug;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreCategoryRequest;
use App\Http\Requests\Admin\UpdateCategoryRequest;
use App\Http\Resources\Taxonomy\AdminCategoryResource;
use App\Models\SupplierCategory;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/** Admin category management (M13). Every change is audited. */
class CategoryController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function index(): AnonymousResourceCollection
    {
        $categories = SupplierCategory::query()->withCount(['suppliers', 'suppliersOnlyHere'])->orderBy('sort_order')->orderBy('name')->get();

        return AdminCategoryResource::collection($categories);
    }

    public function store(StoreCategoryRequest $request): JsonResponse
    {
        $data = $request->validated();
        $data['slug'] ??= UniqueSlug::for(SupplierCategory::class, $data['name']);

        $category = DB::transaction(function () use ($data, $request) {
            $category = SupplierCategory::create($data);
            $category->refresh(); // load database defaults (is_active, sort_order)
            $this->audit->record('taxonomy.category.created', $request->user(), $category, changes: ['after' => $category->only(array_keys($data))]);

            return $category;
        });

        return (new AdminCategoryResource($category->loadCount(['suppliers', 'suppliersOnlyHere'])))->response()->setStatusCode(201);
    }

    public function update(UpdateCategoryRequest $request, SupplierCategory $category): AdminCategoryResource
    {
        DB::transaction(function () use ($request, $category) {
            $before = $category->only(array_keys($request->validated()));
            $category->update($request->validated());

            if ($category->wasChanged()) {
                $changed = array_values(array_intersect(array_keys($category->getChanges()), array_keys($request->validated())));
                $this->audit->record('taxonomy.category.updated', $request->user(), $category, changes: [
                    'before' => array_intersect_key($before, array_flip($changed)),
                    'after' => $category->only($changed),
                ]);
            }
        });

        return new AdminCategoryResource($category->loadCount(['suppliers', 'suppliersOnlyHere']));
    }

    /** Hard delete only while nothing uses the category; otherwise 409 TAXONOMY_IN_USE. */
    public function destroy(Request $request, SupplierCategory $category): Response
    {
        $inUse = $category->suppliers()->count();
        if ($inUse > 0) {
            throw ApiException::taxonomyInUse($inUse);
        }

        // Customer requests, inquiries and deleted businesses can still point at it; the foreign keys decide.
        try {
            DB::transaction(function () use ($request, $category) {
                $this->audit->record('taxonomy.category.deleted', $request->user(), $category, changes: ['before' => $category->only(['slug', 'name'])]);
                $category->delete();
            });
        } catch (QueryException $exception) {
            throw $exception->getCode() === '23000' ? ApiException::taxonomyInUse(0) : $exception;
        }

        return response()->noContent();
    }
}
