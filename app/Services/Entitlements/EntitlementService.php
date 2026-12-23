<?php

namespace App\Services\Entitlements;

use App\Enums\FeatureValueType;
use App\Models\SubscriptionLimit;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierSubscription;

/**
 * Resolves what a supplier's plan allows (MASTER_BLUEPRINT §10.3). Values come from the
 * database, never from constants (§10.1).
 *
 * A supplier with a subscription that is paid up, cancelled but not yet ended, or in its grace period has that
 * plan (WP-2.15); everyone else has the active default plan (Free).
 *
 * Registered as a scoped singleton, so lookups are cached for one request or job only.
 */
class EntitlementService
{
    private ?SubscriptionPlan $defaultPlan = null;

    /** @var array<int, ?SubscriptionPlan> plan from a subscription, by supplier id */
    private array $subscribedPlans = [];

    /** @var array<int, array<string, array{type: FeatureValueType, value: string}>> */
    private array $limitsByPlan = [];

    public function planFor(Supplier $supplier): SubscriptionPlan
    {
        if (! array_key_exists($supplier->id, $this->subscribedPlans)) {
            $this->subscribedPlans[$supplier->id] = SupplierSubscription::query()->entitled()
                ->where('supplier_id', $supplier->id)->latest('id')->with('plan')->first()?->plan;
        }

        return $this->subscribedPlans[$supplier->id] ?? $this->defaultPlan();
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
        $this->subscribedPlans = [];
        $this->limitsByPlan = [];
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
