<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/**
 * Suppliers the signed-in user saved (M16, WP-2.2). Saving is idempotent. A saved supplier that is
 * no longer public is listed by slug only, without profile details (US-M16-01).
 */
class FavoriteController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        // Deleted suppliers stay listed as unavailable so the user can remove them.
        $saved = $user->favoriteSuppliers()->withTrashed()->orderByPivot('created_at', 'desc')->orderByPivot('id', 'desc')->get();
        $public = Supplier::query()->publiclyEligible()->withPublicCard()
            ->whereKey($saved->modelKeys())->get()->keyBy('id');

        $data = $saved->map(function (Supplier $supplier) use ($public, $request): array {
            $row = ['slug' => $supplier->slug, 'saved_at' => $supplier->pivot->created_at?->toIso8601String()];
            $card = $public->get($supplier->id);

            return $card
                ? $row + ['available' => true, 'supplier' => (new PublicSupplierResource($card))->resolve($request)]
                : $row + ['available' => false];
        })->values();

        return response()->json(['data' => $data]);
    }

    public function update(Request $request, Supplier $supplier): Response
    {
        abort_unless(Supplier::query()->publiclyEligible()->whereKey($supplier->id)->exists(), 404);
        /** @var User $user */
        $user = $request->user();
        if ($supplier->members()->whereKey($user->id)->exists()) {
            throw new ApiException(422, 'OWN_BUSINESS', 'You cannot save your own business.');
        }
        // insertOrIgnore: two Save taps at once must not hit the unique key with a 500.
        DB::table('favorites')->insertOrIgnore([
            'user_id' => $user->id, 'supplier_id' => $supplier->id, 'created_at' => now(), 'updated_at' => now(),
        ]);

        return response()->noContent();
    }

    public function destroy(Request $request, Supplier $supplier): Response
    {
        $request->user()->favoriteSuppliers()->detach($supplier->id);

        return response()->noContent();
    }
}
