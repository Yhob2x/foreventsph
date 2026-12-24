<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Services\Entitlements\EntitlementService;
use App\Services\Suppliers\PortfolioService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

/** The plan limits that apply to a business, with current usage (M26; Free plan in Phase 1). */
class EntitlementController extends Controller
{
    public function __invoke(Supplier $supplier, EntitlementService $entitlements, PortfolioService $portfolio): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $plan = $entitlements->planFor($supplier);
        $usage = $portfolio->photoUsage($supplier);

        return response()->json(['data' => [
            'plan' => ['code' => $plan->code, 'name' => $plan->name],
            'limits' => [
                'service_areas' => [
                    'max' => $entitlements->limit($supplier, 'service_areas.max'),
                    'used' => $supplier->allServiceAreas()->count(),
                ],
                'portfolio_photos' => [
                    'max' => $entitlements->limit($supplier, 'portfolio.max_photos'),
                    'used' => $usage['portfolio'],
                ],
                // Photos in albums linked to a service; a before/after pair counts as one (audit R11).
                'catalog_photos' => [
                    'max' => $entitlements->limit($supplier, 'catalog.max_photos'),
                    'used' => $usage['catalog'],
                ],
                'team_members' => [
                    'max' => $entitlements->limit($supplier, 'team.max_members'),
                ],
            ],
            'features' => [
                'analytics_level' => $entitlements->value($supplier, 'analytics.level'),
                'featured_eligible' => $entitlements->allows($supplier, 'featured.eligible'),
                'inquiries_direct' => $entitlements->allows($supplier, 'inquiries.direct'),
                'leads_matching' => $entitlements->allows($supplier, 'leads.matching'),
            ],
        ]]);
    }
}
