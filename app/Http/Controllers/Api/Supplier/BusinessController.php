<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Api\Public\SupplierDiscoveryController;
use App\Http\Controllers\Controller;
use App\Http\Requests\Supplier\StoreSupplierBusinessRequest;
use App\Http\Requests\Supplier\UpdateSupplierProfileRequest;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Http\Resources\Supplier\SupplierBusinessResource;
use App\Models\ModerationAction;
use App\Models\Supplier;
use App\Policies\SupplierPolicy;
use App\Services\Moderation\ModerationActionService;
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

    /** The public profile for its own team, also while it is not online (WP-9.35). */
    public function preview(Supplier $supplier, SupplierDiscoveryController $public): PublicSupplierResource
    {
        Gate::authorize('view', $supplier);

        return $public->profile($supplier);
    }

    public function update(UpdateSupplierProfileRequest $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $this->profiles->update($supplier, $request->user(), $request->profileData());

        return $this->resource($request, $supplier->refresh())->response();
    }

    /** Asks an admin to review a decision about this business (BR-317). Also while it is suspended; the owner only, once per decision. */
    public function askReview(Request $request, Supplier $supplier, string $action, ModerationActionService $decisions): JsonResponse
    {
        Gate::authorize('askReview', $supplier);
        $data = $request->validate(['message' => ['required', 'string', 'min:10', 'max:2000']]);
        $decision = ModerationAction::query()->where('supplier_id', $supplier->id)->where('ulid', $action)->firstOrFail();
        $decisions->appeal($decision, $request->user(), trim($data['message']));

        return $this->resource($request, $supplier)->response();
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
