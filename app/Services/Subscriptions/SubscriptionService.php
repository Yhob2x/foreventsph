<?php

namespace App\Services\Subscriptions;

use App\Enums\PromoEventType;
use App\Enums\SubscriptionStatus;
use App\Models\PromoTemplateEvent;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierSubscription;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Entitlements\EntitlementService;
use App\Support\Audit\AuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Turns a paid plan on (WP-2.15). Payments do not exist yet (Phase 4, OD-04 to OD-06): whatever confirms one
 * later, a gateway or an admin, calls activate(). Until then only `subscriptions:activate` does.
 */
class SubscriptionService
{
    public function __construct(
        private readonly EntitlementService $entitlements,
        private readonly AuditLogger $audit,
    ) {}

    public function activate(Supplier $supplier, SubscriptionPlan $plan, Carbon $until, ?User $actor = null, ?string $reason = null): SupplierSubscription
    {
        return DB::transaction(function () use ($supplier, $plan, $until, $actor, $reason) {
            Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            // One running subscription at a time: the new one replaces it (BR-225).
            $supplier->subscriptions()->entitled()->update(['status' => SubscriptionStatus::Expired]);

            $subscription = new SupplierSubscription;
            $subscription->forceFill([
                'supplier_id' => $supplier->id,
                'subscription_plan_id' => $plan->id,
                'status' => SubscriptionStatus::Active,
                'current_period_start' => now(),
                'current_period_end' => $until,
            ])->save();
            $this->audit->record('subscription.activated', $actor, $subscription, $reason, [
                'supplier' => $supplier->ulid, 'plan' => $plan->code, 'until' => $until->toIso8601String(),
            ]);
            $this->entitlements->flush();
            $this->returnToTemplate($supplier);

            return $subscription;
        });
    }

    /** Leads the supplier back to the premium template they last asked to upgrade for. */
    private function returnToTemplate(Supplier $supplier): void
    {
        if (! $this->entitlements->allows($supplier, 'promo.premium_templates')) {
            return;
        }
        $template = PromoTemplateEvent::query()->where('supplier_id', $supplier->id)->where('type', PromoEventType::Upgrade)
            ->latest('id')->with('template')->first()?->template;
        InAppNotice::toSupplier($supplier, 'subscription.activated', 'Premium templates are ready',
            $template === null ? 'Your plan is active. Open Promo Studio to use every premium template.' : "Your plan is active. Continue with \"{$template->name}\".",
            'promo', $template === null ? [] : ['template' => $template->ulid]);
    }
}
