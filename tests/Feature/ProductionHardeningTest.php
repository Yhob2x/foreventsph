<?php

namespace Tests\Feature;

use App\Providers\AppServiceProvider;
use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ProductionHardeningTest extends TestCase
{
    public function test_pages_and_api_send_security_headers_and_hsts_only_over_https(): void
    {
        $page = $this->get('/about')->assertOk();
        $page->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('X-Frame-Options', 'SAMEORIGIN')
            ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin')->assertHeaderMissing('Strict-Transport-Security');

        $this->getJson('/api/v1/health')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->get('https://localhost/about')->assertHeader('Strict-Transport-Security', 'max-age=31536000');
    }

    public function test_server_errors_on_page_loads_show_the_app_error_page_and_api_keeps_json(): void
    {
        config(['app.debug' => false]);
        Route::middleware('web')->get('/_test/forbidden', fn () => abort(403));
        Route::middleware('web')->get('/_test/broken', fn () => throw new \RuntimeException('boom'));
        Route::middleware('web')->get('/_test/down', fn () => abort(503));

        $this->get('/_test/forbidden')->assertForbidden()->assertInertia(fn (Assert $page) => $page->component('error')->where('status', 403));
        $this->get('/_test/broken')->assertStatus(500)->assertInertia(fn (Assert $page) => $page->component('error')->where('status', 500));
        $this->get('/_test/down')->assertStatus(503)->assertInertia(fn (Assert $page) => $page->component('error')->where('status', 503));
        $this->getJson('/_test/forbidden')->assertForbidden()->assertJsonStructure(['error']);
    }

    public function test_an_expired_session_on_a_form_goes_back_to_the_page(): void
    {
        Route::middleware('web')->post('/_test/form', fn () => throw new TokenMismatchException);

        $this->from('/about')->post('/_test/form')->assertRedirect('/about');
    }

    public function test_trusted_proxies_come_from_configuration(): void
    {
        config(['app.trusted_proxies' => '10.0.0.1']);
        (new AppServiceProvider($this->app))->boot();
        Route::get('/_test/ip', fn (Request $request) => $request->ip().' '.$request->getScheme());

        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.1'])
            ->withHeaders(['X-Forwarded-For' => '203.0.113.7', 'X-Forwarded-Proto' => 'https'])
            ->get('/_test/ip')->assertSee('203.0.113.7 https');
        TrustProxies::flushState();
    }
}
