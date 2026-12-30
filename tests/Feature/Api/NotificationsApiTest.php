<?php

namespace Tests\Feature\Api;

use App\Enums\ContentReportStatus;
use App\Enums\EventRequestStatus;
use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Enums\VerificationStatus;
use App\Models\ContentReport;
use App\Models\Location;
use App\Models\MediaAsset;
use App\Models\Notification;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierInquiry;
use App\Models\SupplierVerification;
use App\Models\User;
use App\Services\EventRequests\EventRequestService;
use App\Services\Moderation\ContentReportService;
use App\Services\Suppliers\SupplierVerificationService;
use App\Support\LocalDate;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/** WP-2.7: in-app notifications — who gets which notice, what it may contain, the API, retention and purge. */
class NotificationsApiTest extends TestCase
{
    use RefreshDatabase;

    private Supplier $supplier;

    private User $owner;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SupplierCategorySeeder::class, ConsentTextSeeder::class, EventTypeSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $this->withoutMiddleware(ThrottleRequests::class);
        $city = new Location;
        $city->forceFill(['name' => 'City of Kabankalan', 'slug' => 'kabankalan-city', 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9920000000'])->save();

        $this->supplier = Supplier::factory()->published()->create(['name' => 'Bloom Studio', 'facebook_url' => 'https://www.facebook.com/bloom.studio.page']);
        $this->supplier->categories()->attach(SupplierCategory::where('slug', 'photography')->value('id'), ['is_primary' => true, 'sort_order' => 0]);
        $this->supplier->serviceAreas()->attach($city->id);
        $this->owner = $this->user('supplier');
        $this->supplier->members()->attach($this->owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $this->admin = $this->user('admin');
    }

    private function user(string $role, array $attributes = []): User
    {
        $user = User::factory()->create($attributes);
        $user->assignRole($role);

        return $user->fresh();
    }

    /** @return list<array<string, mixed>> */
    private function notices(User $user): array
    {
        return $user->notifications()->get()->map(fn ($n) => $n->data)->all();
    }

    private int $sent = 0;

    /** Each message differs: the same inquiry again would be answered with the first (BR-120). */
    private function sendInquiry(array $overrides = []): SupplierInquiry
    {
        $id = $this->postJson("/api/v1/suppliers/{$this->supplier->slug}/inquiries", array_merge([
            'contact_name' => 'Secret Inquirer', 'contact_email' => 'secret-inquirer@example.test', 'contact_mobile' => '09179990001',
            'budget' => 76543, 'message' => 'SECRET-MESSAGE'.str_repeat('.', $this->sent++), 'consent' => true,
        ], $overrides))->assertCreated()->json('data.id');

        return SupplierInquiry::where('ulid', $id)->sole();
    }

    public function test_new_inquiry_notifies_active_accepted_members_only_and_carries_no_private_data(): void
    {
        $invited = $this->user('supplier');
        $this->supplier->members()->attach($invited->id, ['role' => SupplierMemberRole::Staff->value, 'accepted_at' => null]);
        $suspended = $this->user('supplier', ['status' => UserStatus::Suspended]);
        $this->supplier->members()->attach($suspended->id, ['role' => SupplierMemberRole::Staff->value, 'accepted_at' => now()]);
        $otherOwner = $this->user('supplier');
        Supplier::factory()->published()->create()->members()->attach($otherOwner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);

        $this->sendInquiry();

        $notices = $this->notices($this->owner);
        $this->assertCount(1, $notices);
        $this->assertSame('inquiry.received', $notices[0]['type']);
        $this->assertSame("/supplier/inquiries?business={$this->supplier->ulid}", $notices[0]['link']);
        $raw = (string) DB::table('notifications')->value('data');
        foreach (['Secret Inquirer', 'secret-inquirer@example.test', '09179990001', '76543', 'SECRET-MESSAGE'] as $secret) {
            $this->assertStringNotContainsString($secret, $raw);
        }
        $this->assertSame([], $this->notices($invited));
        $this->assertSame([], $this->notices($suspended));
        $this->assertSame([], $this->notices($otherOwner));
    }

    public function test_spam_flagged_inquiry_creates_no_notification(): void
    {
        $this->sendInquiry(['message' => 'https://a.example https://b.example aaaaaaaaaaaaaaaa']);
        $this->assertSame(1, SupplierInquiry::where('is_spam_flagged', true)->count());
        $this->assertSame(0, DB::table('notifications')->count());
    }

    public function test_linked_customer_is_told_when_the_supplier_views_and_marks_replied(): void
    {
        $customer = $this->user('customer');
        $this->actingAs($customer);
        $inquiry = $this->sendInquiry();
        $guestInquiry = tap($this->sendInquiry(), fn ($i) => $i->forceFill(['customer_user_id' => null])->save());

        $this->app['auth']->forgetGuards();
        $this->actingAs($this->owner);
        $base = "/api/v1/supplier/businesses/{$this->supplier->ulid}/inquiries";
        foreach (['viewed', 'responded', 'closed'] as $status) {
            $this->patchJson("{$base}/{$inquiry->ulid}", ['status' => $status])->assertOk();
            $this->patchJson("{$base}/{$guestInquiry->ulid}", ['status' => $status])->assertOk();
        }

        $notices = $this->notices($customer);
        $this->assertEqualsCanonicalizing(['inquiry.seen', 'inquiry.replied'], array_column($notices, 'type'));
        $this->assertSame(['/account/inquiries'], array_values(array_unique(array_column($notices, 'link'))));
        $this->assertStringNotContainsStringIgnoringCase('book', json_encode($notices));
        // The owner got two "new inquiry" notices and nothing about their own status changes.
        $this->assertSame(['inquiry.received', 'inquiry.received'], array_column($this->notices($this->owner), 'type'));
    }

    public function test_publication_decisions_notify_the_business_members_without_the_reason(): void
    {
        $reviews = app(SupplierVerificationService::class);
        foreach (['unpublish', 'publish', 'suspend', 'reinstate'] as $action) {
            $reviews->publicationDecision($this->supplier->fresh(), $this->admin, $action, 'SECRET-ADMIN-REASON');
        }
        $pending = Supplier::factory()->create(['status' => SupplierStatus::PendingReview]);
        $pending->members()->attach($this->owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $reviews->publicationDecision($pending, $this->admin, 'reject', 'SECRET-ADMIN-REASON');

        $notices = $this->notices($this->owner);
        $this->assertEqualsCanonicalizing(
            ['supplier.unpublished', 'supplier.published', 'supplier.suspended', 'supplier.reinstated', 'supplier.rejected'],
            array_column($notices, 'type'),
        );
        $this->assertStringNotContainsString('SECRET-ADMIN-REASON', json_encode($notices));
        $this->assertSame(0, $this->admin->notifications()->count());
    }

    public function test_verification_decisions_and_revocation_notify_members(): void
    {
        $reviews = app(SupplierVerificationService::class);
        $submit = fn () => tap(new SupplierVerification, fn ($v) => $v->forceFill([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'status' => VerificationStatus::Pending,
            'submitted_by_user_id' => $this->owner->id, 'submitted_at' => now(),
        ])->save());

        $first = $submit();
        $reviews->decide($first, $this->admin, VerificationStatus::NeedsInfo, 'More please');
        $reviews->decide($first, $this->admin, VerificationStatus::Rejected, 'No');
        $second = $submit();
        $reviews->decide($second, $this->admin, VerificationStatus::Verified);
        $reviews->revoke($second, $this->admin, 'Closed down');

        $notices = $this->notices($this->owner);
        $this->assertEqualsCanonicalizing(
            ['verification.needs_info', 'verification.rejected', 'verification.verified', 'verification.revoked'],
            array_column($notices, 'type'),
        );
        $this->assertSame("/supplier/verification?business={$this->supplier->ulid}", $notices[0]['link']);
    }

    public function test_moderation_removal_notifies_the_photo_owner(): void
    {
        $ulid = (string) Str::ulid();
        $asset = MediaAsset::forceCreate([
            'ulid' => $ulid, 'supplier_id' => $this->supplier->id, 'collection' => 'portfolio', 'disk' => 'local',
            'path' => "suppliers/{$this->supplier->ulid}/portfolio/{$ulid}/original.jpg", 'visibility' => 'public',
            'mime_type' => 'image/jpeg', 'size_bytes' => 1000, 'checksum_sha256' => str_repeat('a', 64), 'processing_status' => 'ready',
        ]);
        $item = PortfolioItem::forceCreate([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'media_asset_id' => $asset->id,
            'item_type' => 'image', 'visibility' => 'visible', 'moderation_status' => 'approved', 'rights_attested_at' => now(),
        ]);
        $report = ContentReport::forceCreate([
            'target_type' => 'portfolio_item', 'supplier_id' => $this->supplier->id, 'portfolio_item_id' => $item->id,
            'reporter_email' => 'reporter-secret@example.test', 'reason' => 'copyright', 'status' => ContentReportStatus::Open, 'reporter_ip_hash' => 'x',
        ]);

        app(ContentReportService::class)->act($report, $this->admin, 'remove_item', 'Copyright claim', 'Not your own photo');

        $notices = $this->notices($this->owner);
        $this->assertSame(['portfolio.removed'], array_column($notices, 'type'));
        $this->assertStringNotContainsString('reporter-secret', json_encode($notices));
    }

    public function test_event_request_close_spam_rejection_and_expiry_notify_the_customer_as_closed_or_expired(): void
    {
        $customer = $this->user('customer');
        $requests = app(EventRequestService::class);
        $submit = fn () => $requests->submit($customer, [
            'categories' => ['photography'], 'event_type' => 'wedding', 'event_date' => now()->addMonth()->toDateString(),
            'location' => 'kabankalan-city', 'guest_count' => 50, 'budget_total' => 30000, 'notes' => 'SECRET-NOTES',
        ]);

        $requests->decide($submit(), $this->admin, EventRequestStatus::Closed, 'Handled');
        $requests->decide($submit(), $this->admin, EventRequestStatus::RejectedSpam, 'Spam');
        $submit()->forceFill(['event_date' => LocalDate::now()->subDay()->toDateString()])->save();
        $requests->expireDue();
        $requests->cancel($submit(), $customer);

        $notices = $this->notices($customer);
        // No supplier exists here, so each submission also gets the honest no-match notice (WP-3.1).
        $this->assertEqualsCanonicalizing(['event_request.closed', 'event_request.closed', 'event_request.expired', ...array_fill(0, 4, 'event_request.no_match')], array_column($notices, 'type'));
        $json = json_encode($notices);
        $this->assertStringNotContainsStringIgnoringCase('spam', $json);
        $this->assertStringNotContainsString('SECRET-NOTES', $json);
        $this->assertStringNotContainsString('30000', $json);
    }

    public function test_api_lists_counts_and_marks_own_notifications_only(): void
    {
        $this->sendInquiry();
        $this->sendInquiry();
        $other = $this->user('customer');
        $theirs = $this->owner->notifications()->first()->id;

        $this->getJson('/api/v1/me/notifications')->assertUnauthorized();
        $this->actingAs($other)->getJson('/api/v1/me/notifications')->assertOk()->assertJsonCount(0, 'data');
        $this->postJson("/api/v1/me/notifications/{$theirs}/read")->assertNotFound();
        $this->postJson('/api/v1/me/notifications/not-a-uuid/read')->assertNotFound();
        $this->postJson('/api/v1/me/notifications/read-all')->assertNoContent();
        $this->assertSame(2, $this->owner->unreadNotifications()->count());

        $this->actingAs($this->owner);
        $list = $this->getJson('/api/v1/me/notifications')->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.per_page', 20);
        $this->assertSame(['id', 'type', 'title', 'body', 'link', 'read_at', 'created_at'], array_keys($list->json('data.0')));
        $this->getJson('/api/v1/me/notifications/unread-count')->assertOk()->assertExactJson(['data' => ['unread' => 2]]);
        $this->postJson("/api/v1/me/notifications/{$theirs}/read")->assertNoContent();
        $this->getJson('/api/v1/me/notifications/unread-count')->assertJsonPath('data.unread', 1);
        $this->postJson('/api/v1/me/notifications/read-all')->assertNoContent();
        $this->getJson('/api/v1/me/notifications/unread-count')->assertJsonPath('data.unread', 0);

        $this->owner->forceFill(['status' => UserStatus::Suspended])->save();
        $this->getJson('/api/v1/me/notifications')->assertForbidden();
    }

    public function test_prune_removes_old_read_and_very_old_notifications(): void
    {
        $row = fn (int $days, bool $read) => DB::table('notifications')->insert([
            'id' => (string) Str::uuid(), 'type' => 'App\\Notifications\\InAppNotice', 'notifiable_type' => User::class,
            'notifiable_id' => $this->owner->id, 'data' => '{"type":"x"}', 'read_at' => $read ? now() : null,
            'created_at' => now()->subDays($days), 'updated_at' => now(),
        ]);
        $row(91, true);   // pruned
        $row(91, false);  // kept: unread
        $row(30, true);   // kept
        $row(181, false); // pruned

        $this->artisan('model:prune', ['--model' => [Notification::class]])->assertSuccessful();

        $this->assertSame(2, DB::table('notifications')->count());
        $this->assertSame(1, DB::table('notifications')->whereNull('read_at')->count());
    }

    public function test_account_purge_deletes_the_users_notifications(): void
    {
        $this->sendInquiry();
        $this->owner->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()->subDays(31)])->save();

        $this->artisan('account:purge-deleted')->assertSuccessful();

        $this->assertSame(0, DB::table('notifications')->count());
    }
}
