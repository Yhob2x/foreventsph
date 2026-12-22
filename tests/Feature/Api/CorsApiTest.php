<?php

namespace Tests\Feature\Api;

use Tests\TestCase;

/** The app calls its own API from the same origin (ADR-0007): by default no other origin gets CORS access. */
class CorsApiTest extends TestCase
{
    public function test_no_cross_origin_access_by_default(): void
    {
        // The retired separate frontend's origin included.
        foreach (['http://localhost:5173', 'https://attacker.example'] as $origin) {
            $response = $this->call('OPTIONS', '/api/v1/health', server: [
                'HTTP_ORIGIN' => $origin,
                'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'GET',
            ]);

            $this->assertNotSame($origin, $response->headers->get('Access-Control-Allow-Origin'));
            $this->assertNotSame('*', $response->headers->get('Access-Control-Allow-Origin'));
        }
    }

    public function test_an_origin_listed_in_the_config_is_allowed_with_credentials(): void
    {
        config(['cors.allowed_origins' => ['https://partner.example']]);

        $this->call('OPTIONS', '/api/v1/health', server: [
            'HTTP_ORIGIN' => 'https://partner.example',
            'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'GET',
        ])
            ->assertNoContent()
            ->assertHeader('Access-Control-Allow-Origin', 'https://partner.example')
            ->assertHeader('Access-Control-Allow-Credentials', 'true');
    }
}
