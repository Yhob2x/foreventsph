<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * A deliberate, user-safe API error with its own code and message, rendered in the standard
 * envelope by ApiErrorRenderer. Never put internal details in the message.
 */
class ApiException extends RuntimeException
{
    /**
     * @param  array<string, mixed>  $details
     */
    public function __construct(
        public readonly int $status,
        public readonly string $errorCode,
        string $message,
        public readonly array $details = [],
    ) {
        parent::__construct($message);
    }

    /** @param  array<string, mixed>  $details  the decision and how to ask for a review, only after the person proved who they are */
    public static function accountSuspended(string $next = 'Contact foreventsPh support if you think this is a mistake.', array $details = []): self
    {
        return new self(403, 'ACCOUNT_SUSPENDED', "This account is suspended. {$next}", $details);
    }

    /** A taxonomy row that suppliers or customer requests still reference cannot be deleted; it can be deactivated. */
    public static function taxonomyInUse(int $supplierCount): self
    {
        return new self(
            409,
            'TAXONOMY_IN_USE',
            'This item is used by suppliers or customer requests, so it cannot be deleted. Deactivate it instead.',
            ['supplier_count' => $supplierCount],
        );
    }

    public static function googleUnavailable(): self
    {
        return new self(503, 'GOOGLE_UNAVAILABLE', 'Google sign-in is not answering right now. Please try again in a minute.');
    }

    public static function supplierSuspended(): self
    {
        return new self(409, 'SUPPLIER_SUSPENDED', 'This business is suspended, so it cannot be changed. The dashboard shows what you can do.');
    }

    /** For customers: the supplier was suspended, without saying so. */
    public static function supplierUnavailable(): self
    {
        return new self(409, 'SUPPLIER_UNAVAILABLE', 'This supplier is not available right now, so your contact details can\'t be shared with them.');
    }

    public static function emailNotVerified(): self
    {
        return new self(403, 'EMAIL_NOT_VERIFIED', 'Verify your email address first. We can send you a new link from your dashboard.');
    }

    /** A premium promo template needs a plan with `promo.premium_templates` (WP-2.15). */
    public static function premiumRequired(string $message = 'This is a premium template. You can preview it, but saving and downloading need premium access.'): self
    {
        return new self(403, 'PREMIUM_REQUIRED', $message);
    }

    /** An editor changed something only the owner may change; the message says what. */
    public static function ownerOnly(string $message): self
    {
        return new self(403, 'OWNER_ONLY', $message);
    }

    public static function businessLimitReached(int $max): self
    {
        return new self(409, 'BUSINESS_LIMIT_REACHED', "You can manage up to {$max} businesses from one account.", ['max' => $max]);
    }
}
