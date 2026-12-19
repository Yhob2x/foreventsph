<?php

namespace Tests\Feature\Api;

use Tests\TestCase;

class ConventionsApiTest extends TestCase
{
    public function test_unknown_api_route_returns_the_standard_error_envelope(): void
    {
        $this->getJson('/api/v1/does-not-exist')
            ->assertNotFound()
            ->assertJsonPath('error.code', 'NOT_FOUND')
            ->assertJsonStructure(['error' => ['code', 'message', 'details', 'requestId']]);
    }

    public function test_wrong_method_returns_method_not_allowed_envelope(): void
    {
        $this->postJson('/api/v1/health')
            ->assertStatus(405)
            ->assertJsonPath('error.code', 'METHOD_NOT_ALLOWED');
    }

    public function test_valid_incoming_request_id_is_echoed_back(): void
    {
        $this->withHeader('X-Request-Id', 'test-request-0001')
            ->getJson('/api/v1/health')
            ->assertHeader('X-Request-Id', 'test-request-0001');
    }

    public function test_malformed_incoming_request_id_is_replaced(): void
    {
        $response = $this->withHeader('X-Request-Id', '<script>alert(1)</script>')
            ->getJson('/api/v1/health');

        $this->assertMatchesRegularExpression(
            '/^[0-9a-f-]{36}$/',
            (string) $response->headers->get('X-Request-Id')
        );
    }

    public function test_root_url_identifies_the_api_service_without_html(): void
    {
        $this->get('/')
            ->assertOk()
            ->assertJsonPath('service', 'foreventsPh API');
    }
}
