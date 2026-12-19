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

    public static function accountSuspended(): self
    {
        return new self(403, 'ACCOUNT_SUSPENDED', 'This account is suspended. Contact foreventsPh support if you think this is a mistake.');
    }
}
