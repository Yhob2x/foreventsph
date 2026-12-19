<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Http\Requests\Supplier\StoreSupplierBusinessRequest;
use App\Http\Requests\Supplier\UpdateSupplierProfileRequest;
use App\Http\Resources\Supplier\SupplierBusinessResource;
use App\Models\Supplier;
use App\Policies\SupplierPolicy;
use App\Services\Suppliers\SupplierProfileService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/** Supplier business profile for its members (M09). */
class BusinessController extends Controller
{
    public function __construct(
        private readonly SupplierProfileService $profiles,
        private readonly SupplierPolicy $policy,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $businesses = $request->user()->suppliers()
            ->wherePivotNotNull('accepted_at')
            ->orderBy('suppliers.name')
            ->get()
            ->map(fn (Supplier $supplier) => [
                'id' => $supplier->ulid,
                'slug' => $supplier->slug,
                'name' => $supplier->name,
                'status' => $supplier->status->value,
                'completeness_score' => $supplier->completeness_score,
                'role' => $supplier->pivot->role instanceof \BackedEnum ? $supplier->pivot->role->value : $supplier->pivot->role,
            ]);

        return response()->json(['data' => $businesses]);
    }

    public function store(StoreSupplierBusinessRequest $request): JsonResponse
    {
        $supplier = $this->profiles->create($request->user(), $request->profileData());

        return $this->resource($request, $supplier)->response()->setStatusCode(201);
    }

    public function show(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);

        return $this->resource($request, $supplier)->response();
    }

    public function update(UpdateSupplierProfileRequest $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $this->profiles->update($supplier, $request->user(), $request->profileData());

        return $this->resource($request, $supplier->refresh())->response();
    }

    /** Soft delete, owner only; the owner must type the business name to confirm. */
    public function destroy(Request $request, Supplier $supplier): Response
    {
        Gate::authorize('delete', $supplier);

        $confirm = $request->validate(['confirm_name' => ['required', 'string']], [
            'confirm_name.required' => 'Type the business name to confirm.',
        ])['confirm_name'];

        if (mb_strtolower(trim($confirm)) !== mb_strtolower($supplier->name)) {
            throw ValidationException::withMessages(['confirm_name' => 'The name does not match. Type it exactly as shown.']);
        }

        $this->profiles->delete($supplier, $request->user());

        return response()->noContent();
    }

    private function resource(Request $request, Supplier $supplier): SupplierBusinessResource
    {
        return (new SupplierBusinessResource($supplier))->forRole($this->policy->role($request->user(), $supplier)?->value);
    }
}
