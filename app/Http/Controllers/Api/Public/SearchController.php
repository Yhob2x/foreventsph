<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Services\Discovery\SearchGuide;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Help around the search box (WP-9.8). Public suppliers and our own word lists only. */
class SearchController extends Controller
{
    public function __construct(private readonly SearchGuide $guide) {}

    /** While typing. Never logged: half a word is not a search. */
    public function suggestions(Request $request): JsonResponse
    {
        $data = $request->validate(['q' => ['nullable', 'string', 'max:100']]);

        return response()->json(['data' => $this->guide->suggest(trim((string) ($data['q'] ?? '')))]);
    }

    /** After a search without results: the same filters as GET /suppliers. */
    public function alternatives(Request $request): JsonResponse
    {
        $filters = $request->validate(SupplierDiscoveryController::filterRules());
        $found = $this->guide->alternatives($filters);

        return response()->json(['data' => [...$found, 'suppliers' => PublicSupplierResource::collection($found['suppliers'])->resolve($request)]]);
    }
}
