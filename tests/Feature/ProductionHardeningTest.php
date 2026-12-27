<?php

namespace Tests\Feature;

use App\Models\ConsentText;
use App\Models\User;
use App\Providers\AppServiceProvider;
use App\Support\Media\VideoLink;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ProductionHardeningTest extends TestCase
{
    use RefreshDatabase;

    public function test_pages_and_api_send_security_headers_and_hsts_only_over_https(): void
    {
        $page = $this->get('/about')->assertOk();
        $page->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('X-Frame-Options', 'SAMEORIGIN')
            ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin')->assertHeaderMissing('Strict-Transport-Security');

        $this->getJson('/api/v1/health')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->get('https://localhost/about')->assertHeader('Strict-Transport-Security', 'max-age=31536000');
    }

    public function test_pages_only_load_code_from_this_site_and_google_sign_in(): void
    {
        $this->app->usePublicPath(sys_get_temp_dir()); // no `hot` file, also while `composer dev` runs
        config(['filesystems.disks.public.url' => 'https://media.example.test:8443/bucket/storage']);

        $policy = (string) $this->get('/about')->assertOk()->headers->get('Content-Security-Policy');
        $rules = collect(explode('; ', $policy))->mapWithKeys(fn (string $rule) => [strtok($rule, ' ') => $rule]);

        $this->assertSame("script-src 'self' https://accounts.google.com/gsi/client", $rules['script-src'] ?? null);
        $this->assertSame("default-src 'self'", $rules['default-src']);
        $this->assertSame("object-src 'none'", $rules['object-src']);
        $this->assertSame("frame-ancestors 'self'", $rules['frame-ancestors']);
        // Photos may come from the configured storage, wherever that is.
        $this->assertStringContainsString(' https://media.example.test:8443', $rules['img-src']);
        // Every player VideoLink can produce, and Google's button.
        foreach (['https://youtu.be/dQw4w9WgXcQ', 'https://vimeo.com/76979871', 'https://www.facebook.com/reel/123456'] as $link) {
            $this->assertStringContainsString(' https://'.parse_url(VideoLink::parse($link)['embed_url'], PHP_URL_HOST), $rules['frame-src']);
        }
        $this->assertStringContainsString(' https://accounts.google.com/gsi/', $rules['frame-src']);
        $this->get('/about')->assertHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(), payment=(), usb=()');
    }

    public function test_the_policy_is_off_while_vite_serves_the_pages_and_on_laravels_debug_error_page(): void
    {
        $public = sys_get_temp_dir().'/foreventsph-hot-'.uniqid();
        mkdir($public);
        $this->app->usePublicPath($public);
        Route::middleware('web')->get('/_test/broken', fn () => throw new \RuntimeException('boom'));

        config(['app.debug' => true]);
        $this->get('/_test/broken')->assertStatus(500)->assertHeaderMissing('Content-Security-Policy');
        config(['app.debug' => false]);
        $this->get('/_test/broken')->assertStatus(500)->assertHeader('Content-Security-Policy');

        touch($public.'/hot');
        $this->get('/about')->assertOk()->assertHeaderMissing('Content-Security-Policy');
        unlink($public.'/hot');
        rmdir($public);
    }

    public function test_server_errors_on_page_loads_show_the_app_error_page_and_api_keeps_json(): void
    {
        config(['app.debug' => false]);
        Route::middleware('web')->get('/_test/forbidden', fn () => abort(403));
        Route::middleware('web')->get('/_test/broken', fn () => throw new \RuntimeException('boom'));
        Route::middleware('web')->get('/_test/down', fn () => abort(503));
        Route::middleware('web')->get('/_test/busy', fn () => abort(429, headers: ['Retry-After' => '30']));

        $this->get('/_test/busy')->assertStatus(429)->assertHeader('Retry-After', '30')->assertInertia(fn (Assert $page) => $page->component('error')->where('status', 429));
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

    public function test_the_deploy_check_refuses_unsafe_production_settings(): void
    {
        $safe = ['app.env' => 'production', 'app.debug' => false, 'session.secure' => true, 'app.identifier_hash_key' => str_repeat('separate', 5), 'app.trusted_proxies' => '10.0.0.1',
            'app.url' => 'https://example.test', 'cors.allowed_origins' => [], 'session.http_only' => true, 'mail.default' => 'smtp', 'queue.default' => 'database', 'services.google.client_id' => 'test-client'];
        config($safe);
        $this->artisan('deploy:check')->expectsOutputToContain('db:seed')->assertFailed();
        $this->seed();
        $this->artisan('deploy:check')->expectsOutputToContain('still drafts')->expectsOutputToContain('no super admin')->assertSuccessful();
        ConsentText::query()->update(['version' => 'v1']);
        User::factory()->create()->assignRole('super_admin');
        $this->artisan('deploy:check')->doesntExpectOutputToContain('still drafts')->doesntExpectOutputToContain('no super admin')->assertSuccessful();

        foreach ([
            'APP_ENV' => ['app.env' => 'local'],
            'APP_DEBUG' => ['app.debug' => true],
            'SESSION_SECURE_COOKIE' => ['session.secure' => null],
            'IDENTIFIER_HASH_KEY' => ['app.identifier_hash_key' => ''],
            'must be a long random value' => ['app.identifier_hash_key' => 'short'],
            'TRUSTED_PROXIES' => ['app.trusted_proxies' => '10.0.0.1, *'],
            'not *, /0' => ['app.trusted_proxies' => '0.0.0.0/0'],
            'or REMOTE_ADDR' => ['app.trusted_proxies' => 'REMOTE_ADDR'],
            'APP_URL' => ['app.url' => 'http://example.test'],
            'CORS_ALLOWED_ORIGINS' => ['cors.allowed_origins' => ['*']],
            'SESSION_HTTP_ONLY' => ['session.http_only' => false],
            'MAIL_MAILER' => ['mail.default' => 'log'],
            'not log' => ['mail.default' => 'failover'], // its last mailer is the log
            'GOOGLE_CLIENT_ID' => ['services.google.client_id' => null],
            'QUEUE_CONNECTION' => ['queue.default' => 'sync'],
        ] as $setting => $unsafe) {
            config([...$safe, ...$unsafe]);
            $this->artisan('deploy:check')->expectsOutputToContain($setting)->assertFailed();
        }
        config([...$safe, 'app.identifier_hash_key' => config('app.key')]);
        $this->artisan('deploy:check')->expectsOutputToContain('IDENTIFIER_HASH_KEY')->assertFailed();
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
