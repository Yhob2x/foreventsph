<?php

namespace App\Jobs;

use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Services\Entitlements\EntitlementService;
use App\Services\Suppliers\PortfolioService;
use App\Support\EachRow;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/** After an admin changes a plan's photo or service area limit (WP-4.1, O-04): re-apply it to every business on that plan (§10.4). */
class ApplyPlanPhotoCaps implements ShouldQueue
{
    use Queueable;

    public function __construct(public int $planId) {}

    public function handle(PortfolioService $portfolio, EntitlementService $entitlements): void
    {
        $plan = SubscriptionPlan::query()->find($this->planId);
        if ($plan === null) {
            return;
        }
        $entitlements->flush();
        $query = Supplier::query();
        $plan->is_default
            ? $query->whereDoesntHave('subscriptions', fn ($q) => $q->current())
            : $query->whereHas('subscriptions', fn ($q) => $q->current()->where('subscription_plan_id', $plan->id));
        $rows = new EachRow;
        $query->select('id')->chunkById(200, function ($suppliers) use ($portfolio, $entitlements, $rows) {
            foreach ($suppliers as $supplier) {
                $rows->run(fn () => DB::transaction(function () use ($portfolio, $entitlements, $supplier) {
                    $locked = Supplier::query()->whereKey($supplier->id)->lockForUpdate()->firstOrFail();
                    $portfolio->applyPhotoCap($locked);
                    $locked->applyServiceAreaCap($entitlements->limit($locked, 'service_areas.max'));
                }));
            }
        });
        if ($rows->failed > 0) {
            // Shown with the failed jobs, where it can be run again: doing it twice changes nothing.
            throw new RuntimeException("The new limits could not be applied to {$rows->failed} business(es).");
        }
    }
}
