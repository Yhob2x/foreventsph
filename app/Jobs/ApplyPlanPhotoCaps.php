<?php

namespace App\Jobs;

use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Services\Entitlements\EntitlementService;
use App\Services\Suppliers\PortfolioService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;

/** After an admin changes a plan's photo limit (WP-4.1): re-apply it to every business on that plan (§10.4). */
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
        $query->select('id')->chunkById(200, function ($suppliers) use ($portfolio) {
            foreach ($suppliers as $supplier) {
                DB::transaction(fn () => $portfolio->applyPhotoCap(Supplier::query()->whereKey($supplier->id)->lockForUpdate()->firstOrFail()));
            }
        });
    }
}
