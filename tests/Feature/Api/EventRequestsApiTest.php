<?php

namespace Tests\Feature\Api;

use App\Enums\EventRequestStatus;
use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Enums\UserStatus;
use App\Jobs\MatchEventRequest;
use App\Models\AuditLog;
use App\Models\ConsentText;
use App\Models\EventRequest;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\User;
use App\Support\LocalDate;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** WP-2.5: event request capture, states, expiry, admin follow-up and privacy (PRD Q-03). */
class EventRequestsApiTest extends TestCase
{
    use RefreshDatabase;

    private User $customer;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class, SupplierCategorySeeder::class, ConsentTextSeeder::class, EventTypeSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $province = Location::create(['name' => 'Negros Occidental', 'slug' => 'negros-occidental', 'type' => LocationType::Province, 'is_active' => true, 'psgc_code' => '9910000001']);
        Location::create(['name' => 'City of Kabankalan', 'slug' => 'kabankalan-city', 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9910000002', 'parent_id' => $province->id, 'province_id' => $province->id]);
        Location::create(['name' => 'Ilog', 'slug' => 'ilog', 'type' => LocationType::Municipality, 'is_active' => false, 'psgc_code' => '9910000003', 'parent_id' => $province->id, 'province_id' => $province->id]);
        $this->customer = $this->user('customer', 'bea@example.test');
    }

    private function user(string $role, string $email): User
    {
        $user = User::factory()->create(['email' => $email, 'name' => 'Bea Santos']);
        $user->assignRole($role);

        return $user->fresh();
    }

    /** @return array<string, mixed> */
    private function payload(array $overrides = []): array
    {
        return array_merge([
            'categories' => ['catering', 'photography'],
            'event_type' => 'birthday',
            'event_date' => now()->addMonth()->toDateString(),
            'location' => 'kabankalan-city',
            'guest_count' => 100,
            'budget_total' => 30000,
            'notes' => 'Garden party in the afternoon.',
            'consent' => true,
        ], $overrides);
    }

    private function submit(?User $as = null, array $overrides = []): EventRequest
    {
        $id = $this->actingAs($as ?? $this->customer)->postJson('/api/v1/me/event-requests', $this->payload($overrides))
            ->assertCreated()->json('data.id');

        return EventRequest::where('ulid', $id)->sole();
    }

    public function test_customer_submits_a_multi_category_request_with_stored_consent(): void
    {
        $response = $this->actingAs($this->customer)->postJson('/api/v1/me/event-requests', $this->payload())
            ->assertCreated()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.can_cancel', true)
            ->assertJsonPath('data.location.name', 'City of Kabankalan')
            ->assertJsonCount(2, 'data.categories');
        $this->assertSame(['applications', 'budget_total', 'can_cancel', 'categories', 'created_at', 'declined_categories', 'event_date', 'event_time', 'event_type', 'guest_count', 'id', 'location', 'notes', 'open_to_applications', 'status', 'suppliers_declined', 'suppliers_found', 'unmatched_categories'], collect($response->json('data'))->keys()->sort()->values()->all());

        $request = EventRequest::sole();
        $this->assertSame($this->customer->id, $request->customer_user_id);
        $this->assertSame(EventRequestStatus::Submitted, $request->status);
        $this->assertSame(ConsentText::where('consent_key', 'event_request.share_with_matched_suppliers')->value('id'), $request->consent_text_id);
        $this->assertNotNull($request->consent_given_at);
        $this->assertSame(2, $request->categories()->count());
        $this->assertNull(AuditLog::where('action', 'event_request.submitted')->sole()->changes);
    }

    public function test_the_start_time_is_optional_checked_and_shown(): void
    {
        $request = $this->submit(overrides: ['event_time' => '14:30']);
        $this->assertSame('14:30', $request->event_time);
        $this->getJson('/api/v1/me/event-requests')->assertJsonPath('data.0.event_time', '14:30');
        $this->getJson('/api/v1/me/export')->assertJsonPath('data.event_requests.0.event_time', '14:30');
        // The same again is one request (BR-120); another time is another request.
        $this->postJson('/api/v1/me/event-requests', $this->payload(['event_time' => '14:30']))->assertSuccessful()->assertJsonPath('data.id', $request->ulid);
        $this->assertNull($this->submit()->event_time);
        $this->assertSame(2, EventRequest::count());
        foreach (['2:30 PM', '25:00', '14:30:00', ['14:30']] as $wrong) {
            $this->postJson('/api/v1/me/event-requests', $this->payload(['event_time' => $wrong]))->assertJsonValidationErrors(['event_time' => 'Enter the start time, for example 14:30.'], 'error.details');
        }
        $this->actingAs($this->user('admin', 'time@example.test'))->getJson("/api/v1/admin/event-requests/{$request->ulid}")->assertJsonPath('data.event_time', '14:30');
    }

    public function test_validation_rules(): void
    {
        $this->actingAs($this->customer);
        $url = '/api/v1/me/event-requests';
        $this->postJson($url, $this->payload(['consent' => false]))->assertUnprocessable()->assertJsonValidationErrors('consent', 'error.details');
        $this->postJson($url, $this->payload(['categories' => []]))->assertUnprocessable()->assertJsonValidationErrors('categories', 'error.details');
        $this->postJson($url, $this->payload(['categories' => ['catering', 'photography', 'videography', 'sounds-and-lights', 'venues', 'hosts']]))->assertUnprocessable()->assertJsonValidationErrors('categories', 'error.details');
        $this->postJson($url, $this->payload(['categories' => ['not-a-category']]))->assertUnprocessable()->assertJsonValidationErrors('categories.0', 'error.details');
        $this->postJson($url, $this->payload(['event_date' => LocalDate::now()->subDay()->toDateString()]))->assertUnprocessable()->assertJsonValidationErrors('event_date', 'error.details');
        $this->postJson($url, $this->payload(['location' => 'ilog']))->assertUnprocessable()->assertJsonValidationErrors('location', 'error.details');
        $this->postJson($url, $this->payload(['location' => 'negros-occidental']))->assertUnprocessable()->assertJsonValidationErrors('location', 'error.details');
        $this->postJson($url, $this->payload(['guest_count' => 0]))->assertUnprocessable()->assertJsonValidationErrors('guest_count', 'error.details');
        $this->postJson($url, $this->payload(['notes' => str_repeat('a', 2001)]))->assertUnprocessable()->assertJsonValidationErrors('notes', 'error.details');
        $this->postJson($url, $this->payload(['event_date' => LocalDate::today(), 'budget_total' => null, 'notes' => null]))->assertCreated();
        $this->assertSame(1, EventRequest::count());
    }

    public function test_only_active_customers_can_use_the_endpoints(): void
    {
        $this->getJson('/api/v1/me/event-requests')->assertUnauthorized();
        $this->postJson('/api/v1/me/event-requests', $this->payload())->assertUnauthorized();
        foreach (['supplier', 'admin'] as $role) {
            $this->actingAs($this->user($role, "{$role}@example.test"))->getJson('/api/v1/me/event-requests')->assertForbidden();
            $this->postJson('/api/v1/me/event-requests', $this->payload())->assertForbidden();
        }
        $this->customer->forceFill(['status' => UserStatus::Suspended])->save();
        $this->actingAs($this->customer->fresh())->getJson('/api/v1/me/event-requests')->assertForbidden();
        $this->assertSame(0, EventRequest::count());
    }

    public function test_customer_sees_only_their_own_requests(): void
    {
        $mine = $this->submit();
        $other = $this->user('customer', 'other@example.test');
        $theirs = $this->submit($other);

        $this->actingAs($this->customer)->getJson('/api/v1/me/event-requests')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $mine->ulid)->assertJsonPath('meta.total', 1);
        $this->getJson("/api/v1/me/event-requests/{$mine->ulid}")->assertOk()->assertJsonPath('data.notes', 'Garden party in the afternoon.');
        $this->getJson("/api/v1/me/event-requests/{$theirs->ulid}")->assertNotFound();
        $this->postJson("/api/v1/me/event-requests/{$theirs->ulid}/cancel")->assertNotFound();
        $this->assertSame(EventRequestStatus::Submitted, $theirs->fresh()->status);
    }

    public function test_cancel_rules(): void
    {
        $request = $this->submit();
        $this->actingAs($this->customer)->postJson("/api/v1/me/event-requests/{$request->ulid}/cancel")->assertOk()
            ->assertJsonPath('data.status', 'cancelled')->assertJsonPath('data.can_cancel', false);
        $this->postJson("/api/v1/me/event-requests/{$request->ulid}/cancel")->assertStatus(409)->assertJsonPath('error.code', 'EVENT_REQUEST_NOT_OPEN');
        $this->assertSame(1, AuditLog::where('action', 'event_request.cancelled')->count());
    }

    public function test_limiter_allows_five_saved_requests_a_day(): void
    {
        $this->actingAs($this->customer)->postJson('/api/v1/me/event-requests', $this->payload(['consent' => false]))->assertUnprocessable();
        for ($i = 0; $i < 5; $i++) {
            $this->submit(overrides: ['guest_count' => 100 + $i]);
        }
        // The last one again is a repeat (BR-120), not a sixth.
        $this->actingAs($this->customer)->postJson('/api/v1/me/event-requests', $this->payload(['guest_count' => 104]))->assertOk();
        $this->actingAs($this->customer)->postJson('/api/v1/me/event-requests', $this->payload())->assertOk();
        $this->actingAs($this->customer)->postJson('/api/v1/me/event-requests', $this->payload(['guest_count' => 105]))->assertStatus(429);
    }

    /** BR-120: a double click or a retry after a lost answer. */
    public function test_the_same_request_sent_again_is_saved_once(): void
    {
        Queue::fake();
        $first = $this->submit();
        $this->actingAs($this->customer)->postJson('/api/v1/me/event-requests', $this->payload(['categories' => ['photography', 'catering']]))
            ->assertOk()->assertJsonPath('data.id', $first->ulid);
        $this->assertSame(1, EventRequest::count());
        Queue::assertPushed(MatchEventRequest::class, 1);
        $this->assertSame(1, AuditLog::where('action', 'event_request.submitted')->count());

        // A change, another person, or a request that was cancelled: a new one.
        $this->submit(overrides: ['categories' => ['catering']]);
        $this->submit($this->user('customer', 'second@example.test'));
        $this->actingAs($this->customer)->postJson("/api/v1/me/event-requests/{$first->ulid}/cancel")->assertOk();
        $this->submit();
        $this->assertSame(4, EventRequest::count());
    }

    public function test_expiry_command_expires_live_requests_after_the_event_date(): void
    {
        $past = $this->submit();
        $today = $this->submit(overrides: ['event_date' => LocalDate::today()]);
        $cancelled = $this->submit(overrides: ['guest_count' => 101]);
        $cancelled->forceFill(['status' => EventRequestStatus::Cancelled])->save();
        // Dates move into the past by hand, as time passing would.
        EventRequest::whereKey([$past->id, $cancelled->id])->update(['event_date' => LocalDate::now()->subDay()->toDateString()]);

        $this->artisan('event-requests:expire')->expectsOutput('Expired 1 event request(s).')->assertSuccessful();
        $this->assertSame(EventRequestStatus::Expired, $past->fresh()->status);
        $this->assertSame(EventRequestStatus::Submitted, $today->fresh()->status);
        $this->assertSame(EventRequestStatus::Cancelled, $cancelled->fresh()->status);
        $this->assertEquals(['before' => 'submitted', 'after' => 'expired'], AuditLog::where('action', 'event_request.expired')->sole()->changes['status']);
    }

    public function test_event_dates_follow_the_manila_calendar_day(): void
    {
        // 2035-12-31 17:00 UTC is already 2036-01-01 in Manila. Far ahead: the consent text starts when the test runs.
        $this->travelTo(Carbon::parse('2035-12-31 17:00:00', 'UTC'));
        $this->actingAs($this->customer)->postJson('/api/v1/me/event-requests', $this->payload(['event_date' => '2035-12-31']))
            ->assertStatus(422)->assertJsonValidationErrors('event_date', 'error.details');
        $request = $this->submit(overrides: ['event_date' => '2036-01-01']);
        EventRequest::whereKey($request->id)->update(['event_date' => '2035-12-31']);

        $this->artisan('event-requests:expire')->expectsOutput('Expired 1 event request(s).')->assertSuccessful();
        $this->assertSame(EventRequestStatus::Expired, $request->fresh()->status);
    }

    public function test_admin_endpoints_need_the_permission(): void
    {
        $request = $this->submit();
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->getJson('/api/v1/admin/event-requests')->assertUnauthorized();
        foreach (['customer', 'supplier'] as $role) {
            $this->actingAs($this->user($role, "{$role}-2@example.test"));
            $this->getJson('/api/v1/admin/event-requests')->assertForbidden();
            $this->getJson("/api/v1/admin/event-requests/{$request->ulid}")->assertForbidden();
            $this->postJson("/api/v1/admin/event-requests/{$request->ulid}/close", ['note' => 'Followed up'])->assertForbidden();
        }
    }

    public function test_admin_lists_filters_views_contact_and_decides(): void
    {
        $this->customer->profile()->create(['mobile_number' => '09171234567']);
        $first = $this->submit();
        $second = $this->submit(overrides: ['categories' => ['venues'], 'event_date' => now()->addMonths(3)->toDateString()]);
        $admin = $this->user('admin', 'admin@example.test');
        $this->actingAs($admin);

        $list = $this->getJson('/api/v1/admin/event-requests')->assertOk()->assertJsonPath('meta.total', 2);
        $this->assertArrayNotHasKey('customer', $list->json('data.0'));
        $this->getJson('/api/v1/admin/event-requests?category=venues')->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $second->ulid);
        $this->getJson('/api/v1/admin/event-requests?location=kabankalan-city&status=submitted')->assertOk()->assertJsonPath('meta.total', 2);
        $this->getJson('/api/v1/admin/event-requests?date_to='.now()->addMonths(2)->toDateString())->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $first->ulid);
        $this->getJson('/api/v1/admin/event-requests?status=bogus')->assertUnprocessable();

        $this->getJson("/api/v1/admin/event-requests/{$first->ulid}")->assertOk()
            ->assertJsonPath('data.customer.email', 'bea@example.test')
            ->assertJsonPath('data.customer.mobile_number', '09171234567');
        $this->assertSame(1, AuditLog::where('action', 'event_request.contact_viewed')->count());

        $this->postJson("/api/v1/admin/event-requests/{$first->ulid}/close", [])->assertUnprocessable();
        $this->postJson("/api/v1/admin/event-requests/{$first->ulid}/close", ['note' => 'Called the customer'])->assertOk()->assertJsonPath('data.status', 'closed');
        $this->postJson("/api/v1/admin/event-requests/{$first->ulid}/reject-spam", ['note' => 'Too late now'])->assertStatus(409);
        $this->postJson("/api/v1/admin/event-requests/{$second->ulid}/reject-spam", ['note' => 'Test spam text'])->assertOk()->assertJsonPath('data.status', 'rejected_spam');
        $this->assertSame('Called the customer', $first->fresh()->admin_note);

        // Audit rows hold ids and states only, never the note or event details.
        $audit = AuditLog::where('action', 'event_request.closed')->sole();
        $this->assertSame($admin->id, $audit->actor_user_id);
        $this->assertNull($audit->reason);
        $this->assertEquals(['status' => ['before' => 'submitted', 'after' => 'closed']], $audit->changes);

        // The customer never learns about the spam check or reads the admin note.
        $mine = $this->actingAs($this->customer)->getJson("/api/v1/me/event-requests/{$second->ulid}")->assertOk()->assertJsonPath('data.status', 'closed');
        $this->assertStringNotContainsString('Test spam text', (string) $mine->getContent());
    }

    public function test_admin_can_still_mark_a_cancelled_request_as_spam_but_not_close_it(): void
    {
        $request = $this->submit();
        $this->actingAs($this->customer)->postJson("/api/v1/me/event-requests/{$request->ulid}/cancel")->assertOk();
        $notices = $this->customer->notifications()->count();
        $this->actingAs($this->user('admin', 'admin@example.test'));

        $this->postJson("/api/v1/admin/event-requests/{$request->ulid}/close", ['note' => 'Followed up'])->assertStatus(409);
        $this->postJson("/api/v1/admin/event-requests/{$request->ulid}/reject-spam", ['note' => 'Sent and cancelled in bulk'])->assertOk()->assertJsonPath('data.status', 'rejected_spam');
        $this->assertEquals(['status' => ['before' => 'cancelled', 'after' => 'rejected_spam']], AuditLog::where('action', 'event_request.rejected_spam')->sole()->changes);
        $this->assertSame($notices, $this->customer->notifications()->count(), 'the customer closed it already');
        $this->postJson("/api/v1/admin/event-requests/{$request->ulid}/reject-spam", ['note' => 'Once more please'])->assertStatus(409);
    }

    public function test_admin_queue_shows_the_longest_wait_first_for_submitted_requests_only(): void
    {
        $first = $this->submit();
        $this->travel(1)->minutes();
        $second = $this->submit(overrides: ['guest_count' => 101]);
        $this->actingAs($this->user('admin', 'admin@example.test'));

        $this->getJson('/api/v1/admin/event-requests?status=submitted')->assertOk()->assertJsonPath('data.0.id', $first->ulid)->assertJsonPath('data.1.id', $second->ulid);
        $this->getJson('/api/v1/admin/event-requests')->assertOk()->assertJsonPath('data.0.id', $second->ulid);
    }

    public function test_export_includes_requests_and_purge_deletes_them(): void
    {
        $request = $this->submit();
        $this->actingAs($this->customer)->getJson('/api/v1/me/export')->assertOk()
            ->assertJsonPath('data.event_requests.0.id', $request->ulid)
            ->assertJsonCount(2, 'data.event_requests.0.services')
            ->assertJsonPath('data.event_requests.0.notes', 'Garden party in the afternoon.');

        $this->customer->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()->subDays(31)])->save();
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $this->assertSame(0, EventRequest::withTrashed()->count());
        $this->assertSame(0, DB::table('event_request_services')->count());
    }

    public function test_form_page_gets_the_current_consent_wording(): void
    {
        $this->withoutVite();
        $this->get('/account/event-requests/new')->assertRedirect();
        $this->actingAs($this->customer)->get('/account/event-requests/new')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('account-event-request-new')
                ->where('consent', ConsentTextSeeder::TEXTS['event_request.share_with_matched_suppliers'])
                ->where('applicationsConsent', ConsentTextSeeder::TEXTS['event_request.open_to_applications']));
    }

    public function test_applications_are_off_unless_the_customer_agrees(): void
    {
        $closed = $this->submit();
        $this->assertFalse($closed->open_to_applications);
        $this->assertNull($closed->applications_consent_text_id);
        $this->assertNull($closed->applications_consent_given_at);

        $open = $this->submit(overrides: ['open_to_applications' => true]);
        $this->assertTrue($open->open_to_applications);
        $this->assertSame(ConsentText::where('consent_key', 'event_request.open_to_applications')->value('id'), $open->applications_consent_text_id);
        $this->assertNotNull($open->applications_consent_given_at);
        $this->getJson("/api/v1/me/event-requests/{$open->ulid}")->assertOk()->assertJsonPath('data.open_to_applications', true)->assertJsonPath('data.applications', 0);
    }

    public function test_a_customer_can_stop_applications(): void
    {
        $request = $this->submit(overrides: ['open_to_applications' => true]);
        $url = "/api/v1/me/event-requests/{$request->ulid}/close-applications";
        $this->actingAs($this->user('customer', 'other@example.test'))->postJson($url)->assertNotFound();

        $this->actingAs($this->customer);
        $this->postJson($url)->assertOk()->assertJsonPath('data.open_to_applications', false);
        $this->postJson($url)->assertOk();
        $this->assertNotNull($request->fresh()->applications_consent_given_at);
        $this->assertSame(1, AuditLog::where('action', 'event_request.applications_closed')->count());

        $this->postJson("/api/v1/me/event-requests/{$request->ulid}/cancel")->assertOk();
        $this->postJson($url)->assertStatus(409)->assertJsonPath('error.code', 'EVENT_REQUEST_NOT_OPEN');
    }

    public function test_without_the_consent_text_applications_cannot_be_opened(): void
    {
        ConsentText::where('consent_key', 'event_request.open_to_applications')->delete();
        $this->actingAs($this->customer)->postJson('/api/v1/me/event-requests', $this->payload(['open_to_applications' => true]))->assertUnprocessable();
        $this->assertSame(0, EventRequest::count());
        $this->postJson('/api/v1/me/event-requests', $this->payload())->assertCreated();
    }

    public function test_no_supplier_endpoint_exposes_requests(): void
    {
        $this->submit(overrides: ['notes' => 'SECRET-REQUEST-NOTES']);
        $owner = $this->user('supplier', 'owner@example.test');
        $supplier = Supplier::factory()->published()->create();
        $supplier->members()->attach($owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $this->actingAs($owner);
        foreach (['', '/inquiries', '/stats', '/entitlements'] as $path) {
            $response = $this->getJson("/api/v1/supplier/businesses/{$supplier->ulid}{$path}")->assertOk();
            $this->assertStringNotContainsString('SECRET-REQUEST-NOTES', (string) $response->getContent(), $path);
        }
        $this->getJson('/api/v1/me/event-requests')->assertForbidden();
        $this->getJson('/api/v1/admin/event-requests')->assertForbidden();
    }

    public function test_daily_limit_holds_even_when_the_route_limiter_is_passed(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->submit(overrides: ['guest_count' => 10 + $i]);
        }
        Cache::flush();

        $this->actingAs($this->customer)->postJson('/api/v1/me/event-requests', $this->payload())
            ->assertStatus(429)->assertJsonPath('error.code', 'RATE_LIMITED');
        $this->assertSame(5, EventRequest::where('customer_user_id', $this->customer->id)->count());

        $this->travel(25)->hours();
        $this->submit();
    }
}
