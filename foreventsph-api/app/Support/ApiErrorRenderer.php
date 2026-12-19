<?php

namespace App\Support;

use App\Exceptions\ApiException;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

/**
 * Renders every API failure in one predictable envelope:
 *
 * { "error": { "code": "...", "message": "...", "details": {...}, "requestId": "..." } }
 *
 * Internal exception messages are never returned outside debug mode.
 */
class ApiErrorRenderer
{
    public static function render(Throwable $e, Request $request): Response
    {
        // A deliberately built response (e.g. a custom rate-limit response) is returned as-is.
        if ($e instanceof HttpResponseException) {
            return $e->getResponse();
        }

        [$status, $code, $message, $details] = self::describe($e);

        $response = response()->json([
            'error' => [
                'code' => $code,
                'message' => $message,
                'details' => $details,
                'requestId' => $request->attributes->get('request_id'),
            ],
        ], $status);

        if ($e instanceof HttpExceptionInterface) {
            $response->withHeaders(array_intersect_key(
                $e->getHeaders(),
                array_flip(['Retry-After', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'Allow'])
            ));
        }

        return $response;
    }

    /**
     * @return array{0:int,1:string,2:string,3:array<mixed>|object}
     */
    private static function describe(Throwable $e): array
    {
        $empty = (object) [];

        return match (true) {
            $e instanceof ApiException => [$e->status, $e->errorCode, $e->getMessage(), $e->details === [] ? $empty : $e->details],
            $e instanceof ValidationException => [422, 'VALIDATION_ERROR', 'The submitted data is invalid.', $e->errors()],
            $e instanceof AuthenticationException => [401, 'UNAUTHENTICATED', 'Please sign in to continue.', $empty],
            $e instanceof AuthorizationException => [403, 'FORBIDDEN', 'You are not allowed to perform this action.', $empty],
            $e instanceof ModelNotFoundException => [404, 'NOT_FOUND', 'The requested resource was not found.', $empty],
            $e instanceof TokenMismatchException => [419, 'CSRF_TOKEN_MISMATCH', 'Your session expired. Refresh and try again.', $empty],
            $e instanceof ThrottleRequestsException => [429, 'RATE_LIMITED', 'Too many requests. Please wait and try again.', $empty],
            $e instanceof HttpExceptionInterface => self::fromHttpStatus($e->getStatusCode()),
            default => [500, 'SERVER_ERROR', config('app.debug') ? $e->getMessage() : 'Something went wrong on our side.', $empty],
        };
    }

    /**
     * @return array{0:int,1:string,2:string,3:object}
     */
    private static function fromHttpStatus(int $status): array
    {
        [$code, $message] = match ($status) {
            400 => ['BAD_REQUEST', 'The request is malformed.'],
            401 => ['UNAUTHENTICATED', 'Please sign in to continue.'],
            403 => ['FORBIDDEN', 'You are not allowed to perform this action.'],
            404 => ['NOT_FOUND', 'The requested resource was not found.'],
            405 => ['METHOD_NOT_ALLOWED', 'This method is not supported for this endpoint.'],
            409 => ['CONFLICT', 'The request conflicts with the current state.'],
            413 => ['PAYLOAD_TOO_LARGE', 'The submitted data is too large.'],
            419 => ['CSRF_TOKEN_MISMATCH', 'Your session expired. Refresh and try again.'],
            429 => ['RATE_LIMITED', 'Too many requests. Please wait and try again.'],
            503 => ['SERVICE_UNAVAILABLE', 'The service is temporarily unavailable.'],
            default => $status >= 500
                ? ['SERVER_ERROR', 'Something went wrong on our side.']
                : ['HTTP_ERROR', 'The request could not be completed.'],
        };

        return [$status, $code, $message, (object) []];
    }
}
