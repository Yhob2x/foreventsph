<?php

namespace App\Support\Auth;

use App\Exceptions\ApiException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * Verifies a Google Identity Services ID token (ADR-0004).
 *
 * shortcut: uses Google's tokeninfo endpoint (one HTTP call per sign-in) instead of local JWT
 * verification against Google's public keys; move to local verification if sign-in volume grows.
 */
class GoogleIdToken
{
    private const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

    /**
     * @return array{sub: string, email: string, name: string}|null null when the token is not valid for this app
     */
    public function verify(string $credential): ?array
    {
        $clientId = (string) config('services.google.client_id');
        if ($clientId === '') {
            return null;
        }

        try {
            $response = Http::timeout(5)->get('https://oauth2.googleapis.com/tokeninfo', ['id_token' => $credential]);
        } catch (ConnectionException) {
            throw ApiException::googleUnavailable();
        }
        if ($response->serverError()) {
            throw ApiException::googleUnavailable();
        }
        if (! $response->ok()) {
            return null;
        }

        $claims = $response->json();
        if (! is_array($claims)
            || ($claims['aud'] ?? null) !== $clientId
            || ! in_array($claims['iss'] ?? null, self::ISSUERS, true)
            || ($claims['email_verified'] ?? null) !== 'true'
            || (int) ($claims['exp'] ?? 0) <= time()
            || ! is_string($claims['sub'] ?? null)
            || ! is_string($claims['email'] ?? null)) {
            return null;
        }

        $email = mb_strtolower($claims['email']);

        return [
            'sub' => $claims['sub'],
            'email' => $email,
            'name' => is_string($claims['name'] ?? null) && trim($claims['name']) !== '' ? trim($claims['name']) : strstr($email, '@', true),
        ];
    }
}
