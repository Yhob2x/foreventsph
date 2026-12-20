<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\MeResource;
use App\Models\SupplierCategory;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The categories the signed-in user follows (onboarding topics, WP-2.1). Replaces the whole set.
 */
class InterestController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'categories' => ['present', 'array', 'max:20'],
            'categories.*' => ['string', 'distinct', Rule::exists('supplier_categories', 'slug')->where('is_active', true)],
        ]);

        /** @var User $user */
        $user = $request->user();
        $user->interests()->sync(SupplierCategory::whereIn('slug', $validated['categories'])->pluck('id'));

        return MeResource::make($user->load(['roles', 'suppliers', 'interests']))->response();
    }
}
