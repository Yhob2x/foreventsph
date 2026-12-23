<?php

namespace Tests\Feature\Api;

use App\Models\User;
use App\Support\ApiErrorRenderer;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use Tests\TestCase;

class ErrorRendererApiTest extends TestCase
{
    use RefreshDatabase;

    private function apiRequest(): Request
    {
        $request = Request::create('/api/v1/example', 'GET');
        $request->attributes->set('request_id', 'test-request-0002');

        return $request;
    }

    public function test_prebuilt_http_response_exceptions_are_returned_unchanged(): void
    {
        $custom = response()->json(['custom' => true], 429, ['Retry-After' => '30']);

        $response = ApiErrorRenderer::render(new HttpResponseException($custom), $this->apiRequest());

        $this->assertSame(429, $response->getStatusCode());
        $this->assertSame('{"custom":true}', $response->getContent());
        $this->assertSame('30', $response->headers->get('Retry-After'));
    }

    public function test_bad_request_has_its_own_code(): void
    {
        $response = ApiErrorRenderer::render(new BadRequestHttpException('raw detail'), $this->apiRequest());

        $this->assertSame(400, $response->getStatusCode());
        $body = json_decode((string) $response->getContent(), true);
        $this->assertSame('BAD_REQUEST', $body['error']['code']);
        $this->assertSame('test-request-0002', $body['error']['requestId']);
        $this->assertStringNotContainsString('raw detail', (string) $response->getContent());
    }

    public function test_throttling_returns_rate_limited_with_retry_after(): void
    {
        $response = ApiErrorRenderer::render(
            new ThrottleRequestsException('Too Many Attempts.', null, ['Retry-After' => 42]),
            $this->apiRequest()
        );

        $this->assertSame(429, $response->getStatusCode());
        $this->assertSame('RATE_LIMITED', json_decode((string) $response->getContent(), true)['error']['code']);
        $this->assertSame('42', (string) $response->headers->get('Retry-After'));
    }

    public function test_unexpected_exceptions_hide_internal_messages_outside_debug(): void
    {
        config(['app.debug' => false]);

        $response = ApiErrorRenderer::render(new RuntimeException('SQLSTATE secret detail'), $this->apiRequest());

        $this->assertSame(500, $response->getStatusCode());
        $this->assertStringNotContainsString('secret detail', (string) $response->getContent());
        $this->assertSame('SERVER_ERROR', json_decode((string) $response->getContent(), true)['error']['code']);
    }

    public function test_a_signed_in_account_has_its_own_api_rate_limit(): void
    {
        config(['app.api_rate_limit' => 2, 'app.api_guest_rate_limit' => 100]);
        $this->actingAs(User::factory()->create());

        $this->getJson('/api/v1/health')->assertOk();
        $this->getJson('/api/v1/health')->assertOk();
        $this->getJson('/api/v1/health')->assertStatus(429)->assertJsonPath('error.code', 'RATE_LIMITED');
    }

    public function test_api_rate_limit_is_enforced_end_to_end(): void
    {
        config(['app.api_guest_rate_limit' => 2]);
        RateLimiter::clear('127.0.0.1');

        $this->getJson('/api/v1/health')->assertOk();
        $this->getJson('/api/v1/health')->assertOk();
        $this->getJson('/api/v1/health')
            ->assertStatus(429)
            ->assertJsonPath('error.code', 'RATE_LIMITED')
            ->assertHeader('Retry-After');
    }
}
