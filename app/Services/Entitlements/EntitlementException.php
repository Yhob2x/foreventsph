<?php

namespace App\Services\Entitlements;

use RuntimeException;

/**
 * Raised when plan data is missing or inconsistent. Entitlement checks fail closed.
 */
final class EntitlementException extends RuntimeException
{
    public static function noDefaultPlan(): self
    {
        return new self('No active default subscription plan is configured. Run the SubscriptionCatalogueSeeder.');
    }

    public static function unknownFeature(string $featureKey, string $planCode): self
    {
        return new self("Plan [{$planCode}] has no value for feature [{$featureKey}].");
    }

    public static function wrongType(string $featureKey, string $expected, string $actual): self
    {
        return new self("Feature [{$featureKey}] is of type [{$actual}], not [{$expected}].");
    }

    public static function invalidValue(string $featureKey, string $value): self
    {
        return new self("Feature [{$featureKey}] has an invalid stored value [{$value}].");
    }
}
