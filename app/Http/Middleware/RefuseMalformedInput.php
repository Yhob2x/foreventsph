<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Refuses text that is not valid UTF-8 or holds a NUL byte, before any rule or query sees it. The `string` rule lets
 * both through; stored, such a text would break every JSON answer that contains it, for example a supplier's inbox.
 */
class RefuseMalformedInput
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_if(self::malformed($request->input()), 400);
        // Fortify lower-cases the email before it validates it.
        if ($request->is('forgot-password', 'reset-password') && ! is_string($request->input('email') ?? '')) {
            throw ValidationException::withMessages(['email' => 'Enter an email address like name@example.com.']);
        }

        return $next($request);
    }

    private static function malformed(mixed $value): bool
    {
        if (is_array($value)) {
            foreach ($value as $key => $item) {
                if (self::malformed($key) || self::malformed($item)) {
                    return true;
                }
            }

            return false;
        }

        return is_string($value) && (str_contains($value, "\0") || ! mb_check_encoding($value, 'UTF-8'));
    }
}
