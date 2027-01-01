<?php

namespace Tests\Feature\Security;

use App\Enums\SupplierStatus;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\SupplierPackage;
use App\Models\SupplierService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Exceptions;
use Tests\Concerns\MatchingFixtures;
use Tests\TestCase;

/** What a hostile request may write, read or leave behind. */
class DataExposureTest extends TestCase
{
    use MatchingFixtures, RefreshDatabase;

    private Supplier $studio;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        $this->studio = $this->supplier('Zyxcam Studio', ['facebook_url' => 'https://www.facebook.com/zyxcam.studio']);
    }

    private function inquiry(array $more = []): array
    {
        return ['contact_name' => 'Sample Person', 'contact_email' => 'private-person@example.test', 'consent' => true, 'message' => 'Hello', ...$more];
    }

    public function test_a_cursor_with_an_empty_value_is_refused(): void
    {
        $cursor = rtrim(strtr(base64_encode(json_encode(['turn' => null, 'supplier_newest_id' => 2, '_pointsToNextItems' => true])), '+/', '-_'), '=');
        $this->assertLessThan(500, $this->getJson("/api/v1/portfolio?cursor={$cursor}")->status());
    }

    public function test_one_search_box_text_does_not_become_hundreds_of_text_scans(): void
    {
        $longest = 0;
        \DB::listen(function ($query) use (&$longest): void {
            $longest = max($longest, substr_count(strtolower($query->sql), ' like '));
        });
        $this->getJson('/api/v1/suppliers?exact=1&q='.rawurlencode(implode(' ', array_map(fn ($c) => "q{$c}x", range('a', 'y')))))->assertOk();
        $this->assertLessThanOrEqual(100, $longest);
    }

    public function test_a_database_error_does_not_write_the_customers_contact_to_the_log(): void
    {
        Exceptions::fake();
        // A column that does not exist. Changing the table instead would make MySQL commit the rows of this test.
        SupplierInquiry::creating(fn (SupplierInquiry $inquiry) => $inquiry->forceFill(['broken' => 1]));
        $response = $this->postJson("/api/v1/suppliers/{$this->studio->slug}/inquiries", $this->inquiry())->assertStatus(500);
        $this->assertInstanceOf(QueryException::class, $response->exception);
        config(['app.debug' => false]);
        $hidden = $this->postJson("/api/v1/suppliers/{$this->studio->slug}/inquiries", $this->inquiry())->assertStatus(500);
        $this->assertSame('Something went wrong on our side.', $hidden->json('error.message'));
        $this->assertStringNotContainsString('private-person@example.test', (string) $response->exception?->getMessage());
    }

    public function test_a_closed_service_is_not_named_by_its_package(): void
    {
        $service = SupplierService::forceCreate(['supplier_id' => $this->studio->id, 'supplier_category_id' => $this->studio->categories()->value('supplier_categories.id'), 'name' => 'Withdrawn Boudoir Shoot', 'is_active' => false]);
        SupplierPackage::forceCreate(['supplier_id' => $this->studio->id, 'supplier_service_id' => $service->id, 'name' => 'Basic', 'price_type' => 'on_request', 'is_active' => true]);
        $this->assertStringNotContainsString('Withdrawn Boudoir Shoot', $this->getJson("/api/v1/suppliers/{$this->studio->slug}")->assertOk()->assertSee('Basic')->getContent());
    }

    public function test_a_suspended_or_draft_business_is_gone_from_every_public_surface(): void
    {
        $slug = $this->studio->slug;
        foreach ([SupplierStatus::Suspended, SupplierStatus::Draft, SupplierStatus::PendingReview] as $status) {
            $this->studio->forceFill(['status' => $status])->save();
            foreach (["/api/v1/suppliers/{$slug}", "/suppliers/{$slug}", "/share/suppliers/{$slug}", "/share/suppliers/{$slug}/card", "/rankings/top/share/{$slug}"] as $url) {
                $this->get($url)->assertNotFound()->assertDontSee('Zyxcam Studio');
            }
            foreach (['views', 'contact-clicks', 'inquiries'] as $write) {
                $this->postJson("/api/v1/suppliers/{$slug}/{$write}", $this->inquiry())->assertNotFound();
            }
            foreach (['/api/v1/suppliers?per_page=50', '/api/v1/portfolio', '/api/v1/suppliers?q=zyxcam', '/api/v1/search/suggestions?q=zyxcam', '/api/v1/search/alternatives?verified=1', '/api/v1/featured', '/api/v1/spotlight', '/api/v1/full-packages', '/sitemap.xml', '/rankings', '/rankings/top', '/'] as $url) {
                $body = $this->get($url)->assertOk()->getContent();
                // The answer to a search repeats the typed words, so look for the business itself.
                $this->assertStringNotContainsString($slug, $body, $url);
                $this->assertStringNotContainsString('Zyxcam Studio', $body, $url);
            }
        }
    }

    public function test_extra_fields_never_reach_protected_columns(): void
    {
        $evil = ['status' => 'published', 'verification_status' => 'verified', 'views_30d' => 9999, 'response_rate' => 1, 'completeness_score' => 100, 'supplier_id' => 1, 'id' => 77, 'ulid' => 'x', 'created_by_user_id' => 1, 'published_at' => '2020-01-01', 'deleted_at' => '2020-01-01'];
        // Production drops unknown attributes silently, so look there as well.
        foreach ([true, false] as $strict) {
            Model::preventSilentlyDiscardingAttributes($strict);
            $draft = $this->supplier('Draft '.(int) $strict, ['status' => SupplierStatus::Draft, 'verification_status' => 'not_submitted', 'completeness_score' => 0]);
            $owner = $this->member($draft, 'draft'.(int) $strict.'@example.test');
            $this->actingAs($owner)->patchJson("/api/v1/supplier/businesses/{$draft->ulid}", ['tagline' => 'New', ...$evil])->assertOk();
            $fresh = $draft->fresh();
            $this->assertSame(['New', SupplierStatus::Draft, 'not_submitted', 0, null], [$fresh->tagline, $fresh->status, $fresh->verification_status->value, (int) $fresh->views_30d, $fresh->response_rate]);
            $this->assertLessThan(100, (int) $fresh->completeness_score);

            $this->actingAs($this->customer)->patchJson('/api/v1/me', ['name' => 'Bea', 'mobile_number' => null, 'email' => 'taken@example.test', 'status' => 'suspended', 'roles' => ['super_admin'], 'email_verified_at' => null])->assertOk();
            $this->assertSame(['bea-secret@example.test', ['customer']], [$this->customer->fresh()->email, $this->customer->fresh()->getRoleNames()->all()]);
        }
        app('auth')->forgetGuards();
        $this->postJson("/api/v1/suppliers/{$this->studio->slug}/inquiries", $this->inquiry(['customer_user_id' => $this->customer->id, 'spam_score' => 0, 'is_spam_flagged' => false, 'status' => 'closed', 'message' => 'https://a.test https://b.test aaaaaaaaaaaaaaaaaa']))->assertCreated();
        $saved = SupplierInquiry::query()->latest('id')->first();
        $this->assertSame([null, true, 'new'], [$saved->customer_user_id, (bool) $saved->is_spam_flagged, $saved->status->value]);
    }

    public function test_hostile_bodies_are_refused_without_a_server_error(): void
    {
        $owner = $this->member($this->studio, 'owner@example.test');
        $base = "/api/v1/supplier/businesses/{$this->studio->ulid}";
        $calls = [
            [null, 'POST', "/api/v1/suppliers/{$this->studio->slug}/inquiries", $this->inquiry(), ['contact_name', 'contact_email', 'contact_mobile', 'preferred_contact_method', 'event_type', 'event_date', 'event_time', 'location', 'guest_count', 'budget', 'interest', 'package', 'event_plan', 'message', 'search', 'consent']],
            [null, 'POST', "/api/v1/suppliers/{$this->studio->slug}/views", [], ['ref', 'place', 'search']],
            [null, 'POST', "/api/v1/suppliers/{$this->studio->slug}/share-visits", [], ['ref']],
            [null, 'POST', '/api/v1/reports', ['target_type' => 'supplier', 'target' => $this->studio->slug, 'reason' => 'spam'], ['target_type', 'target', 'reason', 'details', 'reporter_email']],
            [null, 'POST', '/api/v1/help/messages', ['body' => 'Hi', 'email' => 'a@example.test'], ['body', 'email']],
            [null, 'POST', '/api/v1/auth/google', [], ['credential', 'account_type', 'business_name', 'accept_terms']],
            [null, 'POST', '/login', ['email' => 'a@example.test', 'password' => 'x'], ['email', 'password']],
            [null, 'POST', '/forgot-password', [], ['email']],
            [null, 'POST', '/reset-password', ['email' => 'a@example.test', 'token' => 'x', 'password' => 'long-enough-pass', 'password_confirmation' => 'long-enough-pass'], ['email', 'token', 'password']],
            [$owner, 'PATCH', $base, [], ['name', 'slug', 'tagline', 'description', 'base_location', 'public_email', 'public_phone', 'facebook_url', 'website_url', 'years_in_business']],
            [$owner, 'POST', "{$base}/services", ['name' => 'Shoot', 'category' => 'photography'], ['name', 'category', 'price_from', 'price_unit', 'specs', 'specs.style']],
            [$owner, 'POST', "{$base}/packages", ['name' => 'Pack', 'category' => 'photography', 'price_type' => 'fixed', 'price_from' => '10.00'], ['name', 'category', 'service', 'price_type', 'price_from', 'price_to', 'min_guests', 'inclusions', 'inclusions.0', 'specs', 'specs.style', 'full_event', 'album', 'price_unit', 'details', 'details.price_basis', 'details.exclusions', 'details.exclusions.0', 'details.extra_charges', 'details.duration', 'details.turnaround', 'details.areas', 'details.terms']],
            [$owner, 'POST', "{$base}/albums", ['title' => 'Album'], ['title', 'event_month', 'event_type', 'location', 'category', 'tags', 'tags.style', 'layout']],
            [$owner, 'PUT', "{$base}/attributes", ['category' => 'photography', 'values' => []], ['category', 'values', 'values.style', 'values.coverage']],
            [$owner, 'PUT', "{$base}/categories", [], ['categories', 'categories.0', 'primary']],
            [$owner, 'POST', "{$base}/quotations", ['lines' => [['description' => 'A', 'quantity' => 1, 'unit_price' => 1]]], ['event_date', 'event_time', 'valid_until', 'lines', 'lines.0', 'lines.0.quantity', 'inquiry', 'proposal']],
            [$owner, 'POST', "{$base}/portfolio/videos", [], ['url', 'caption', 'album']],
            [$owner, 'POST', "{$base}/team/invites", [], ['email', 'role']],
            [$this->customer, 'PUT', '/api/v1/me/interests', [], ['categories', 'categories.0']],
            [$this->customer, 'POST', '/api/v1/me/event-requests', ['categories' => ['photography'], 'event_type' => 'wedding', 'event_date' => now()->addMonth()->toDateString(), 'location' => 'kabankalan-city', 'guest_count' => 10, 'consent' => true], ['categories', 'categories.0', 'event_type', 'event_date', 'event_time', 'location', 'guest_count', 'budget_total', 'notes', 'plan']],
            [$this->customer, 'POST', '/api/v1/me/event-plans', ['request_key' => (string) \Str::uuid(), 'title' => 'Plan', 'event_type' => 'wedding'], ['request_key', 'title', 'event_type', 'event_date', 'event_time', 'colors', 'colors.0', 'services', 'budget_total', 'checklist', 'setting']],
        ];
        $values = ['array' => ['x'], 'nested' => ['a' => ['b' => 1]], 'nul' => "ab\0cd", 'number' => 9.9e300, 'bool' => true, 'long' => str_repeat('9', 70000)];
        $this->withoutMiddleware(ThrottleRequests::class);
        $failed = [];
        foreach ($calls as [$user, $method, $url, $body, $keys]) {
            app('auth')->forgetGuards();
            if ($user !== null) {
                $this->actingAs($user);
            }
            foreach ($keys as $key) {
                foreach ($values as $kind => $value) {
                    $sent = $body;
                    data_set($sent, $key, $value);
                    $response = $this->json($method, $url, $sent);
                    if ($response->getStatusCode() >= 500) {
                        $failed[] = "{$kind} {$key}: {$method} ".str_replace([$this->studio->ulid, $this->studio->slug], '…', $url).' -> '.mb_substr(mb_scrub((string) $response->exception?->getMessage()), 0, 130);
                    }
                }
            }
        }
        $this->assertSame([], $failed);
    }

    public function test_text_that_is_not_utf_8_is_refused_before_it_is_saved(): void
    {
        $this->post("/api/v1/suppliers/{$this->studio->slug}/inquiries", $this->inquiry(['contact_name' => "Bad \xFF\xFE name"]), ['Accept' => 'application/json'])->assertStatus(400);
        $this->actingAs($this->member($this->studio, 'owner@example.test'));
        $this->assertLessThan(500, $this->getJson("/api/v1/supplier/businesses/{$this->studio->ulid}/inquiries")->status(), 'One guest message breaks the inbox.');
    }

    public function test_private_answers_are_not_cacheable_by_others_and_other_sites_get_no_cors(): void
    {
        $this->actingAs($this->member($this->studio, 'owner@example.test'));
        $base = "/api/v1/supplier/businesses/{$this->studio->ulid}";
        foreach (['/api/v1/me', '/api/v1/me/export', '/api/v1/me/notifications', $base, "{$base}/inquiries", "{$base}/stats", "{$base}/billing", '/account'] as $url) {
            $response = $this->get($url, ['Origin' => 'https://evil.example', 'Accept' => 'application/json'])->assertOk();
            $this->assertMatchesRegularExpression('/private|no-store/', (string) $response->headers->get('Cache-Control'), $url);
            $this->assertStringNotContainsString('public', (string) $response->headers->get('Cache-Control'), $url);
            $this->assertFalse($response->headers->has('Access-Control-Allow-Origin'), $url);
        }
    }

    public function test_writes_need_the_csrf_token_and_a_forwarded_address_does_not_reset_the_limit(): void
    {
        foreach (range(1, 30) as $n) {
            $this->withHeader('X-Forwarded-For', "198.51.100.{$n}")->postJson("/api/v1/suppliers/{$this->studio->slug}/inquiries", $this->inquiry(['contact_email' => "p{$n}@example.test"]))->assertCreated();
        }
        $this->withHeader('X-Forwarded-For', '198.51.100.99')->postJson("/api/v1/suppliers/{$this->studio->slug}/inquiries", $this->inquiry(['contact_email' => 'p99@example.test']))->assertTooManyRequests();

        $this->app['env'] = 'csrf-check';
        $this->actingAs($this->customer);
        foreach ([['PATCH', '/api/v1/me'], ['DELETE', '/api/v1/me'], ['PUT', '/api/v1/me/interests'], ['POST', '/api/v1/me/event-requests'], ['POST', '/api/v1/reports'], ['POST', '/logout'], ['POST', '/login']] as [$method, $url]) {
            $this->assertSame(419, $this->json($method, $url)->status(), $url);
        }
    }
}
