<?php

namespace App\Services\Entitlements;

use App\Enums\FeatureValueType;
use App\Models\SubscriptionLimit;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierSubscription;
use App\Services\Billing\SubscriptionService;

/**
 * Resolves what a supplier's plan allows (MASTER_BLUEPRINT §10.3). Values come from the
 * database, never from constants (§10.1).
 *
 * The plan of the supplier's active or past-due (grace period) subscription, else the active default plan (Free).
 *
 * Registered as a scoped singleton, so lookups are cached for one request or job only.
 */
class EntitlementService
{
    private ?SubscriptionPlan $defaultPlan = null;

    /** @var array<int, array<string, array{type: FeatureValueType, value: string}>> */
    private array $limitsByPlan = [];

    /** @var array<int, SubscriptionPlan> */
    private array $planBySupplier = [];

    public function planFor(Supplier $supplier): SubscriptionPlan
    {
        if (! isset($this->planBySupplier[$supplier->id])) {
            $subscription = SupplierSubscription::query()->where('supplier_id', $supplier->id)->current()->with('plan')->first();
            // A plan past its end (and grace) stops applying now, not when the hourly job next runs.
            $this->planBySupplier[$supplier->id] = $subscription?->grantsPlanNow() ? $subscription->plan : $this->defaultPlan();
        }

        return $this->planBySupplier[$supplier->id];
    }

    /**
     * Looks up the plans of many suppliers at once, so a list can ask about each without a query per row.
     *
     * @param  array<int, int>  $supplierIds
     */
    public function preload(array $supplierIds): void
    {
        $graceDays = SubscriptionService::graceDays();
        $current = SupplierSubscription::query()->whereIn('supplier_id', $supplierIds)->current()->with('plan')->get()->keyBy('supplier_id');
        foreach ($supplierIds as $id) {
            $subscription = $current->get($id);
            $this->planBySupplier[$id] = $subscription?->grantsPlanNow($graceDays) ? $subscription->plan : $this->defaultPlan();
        }
    }

    public function defaultPlan(): SubscriptionPlan
    {
        return $this->defaultPlan ??= SubscriptionPlan::query()
            ->where('is_default', true)
            ->where('is_active', true)
            ->first() ?? throw EntitlementException::noDefaultPlan();
    }

    /**
     * Integer limit for the feature, or null when the plan allows an unlimited amount.
     */
    public function limit(Supplier $supplier, string $featureKey): ?int
    {
        $raw = $this->raw($supplier, $featureKey, FeatureValueType::Integer);

        if ($raw === 'unlimited') {
            return null;
        }

        if (! ctype_digit($raw)) {
            throw EntitlementException::invalidValue($featureKey, $raw);
        }

        return (int) $raw;
    }

    public function allows(Supplier $supplier, string $featureKey): bool
    {
        $raw = $this->raw($supplier, $featureKey, FeatureValueType::Boolean);

        return match ($raw) {
            'true', '1' => true,
            'false', '0' => false,
            default => throw EntitlementException::invalidValue($featureKey, $raw),
        };
    }

    public function value(Supplier $supplier, string $featureKey): string
    {
        return $this->raw($supplier, $featureKey, FeatureValueType::Enum);
    }

    /**
     * Clears cached lookups, e.g. after a plan or limit changes.
     */
    public function flush(): void
    {
        $this->defaultPlan = null;
        $this->limitsByPlan = [];
        $this->planBySupplier = [];
    }

    private function raw(Supplier $supplier, string $featureKey, FeatureValueType $expected): string
    {
        $plan = $this->planFor($supplier);
        $limits = $this->limitsFor($plan);

        $entry = $limits[$featureKey] ?? throw EntitlementException::unknownFeature($featureKey, $plan->code);

        if ($entry['type'] !== $expected) {
            throw EntitlementException::wrongType($featureKey, $expected->value, $entry['type']->value);
        }

        return $entry['value'];
    }

    /**
     * @return array<string, array{type: FeatureValueType, value: string}>
     */
    private function limitsFor(SubscriptionPlan $plan): array
    {
        return $this->limitsByPlan[$plan->id] ??= SubscriptionLimit::query()
            ->where('subscription_plan_id', $plan->id)
            ->with('feature')
            ->get()
            ->mapWithKeys(fn (SubscriptionLimit $limit) => [
                $limit->feature->feature_key => [
                    'type' => $limit->feature->value_type,
                    'value' => $limit->value,
                ],
            ])
            ->all();
    }
}
