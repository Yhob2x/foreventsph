<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Models\CategoryAttribute;
use App\Models\ContentReport;
use App\Models\EventRequest;
use App\Models\Location;
use App\Models\MediaAsset;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierInquiry;
use App\Models\User;
use Database\Seeders\CategoryAttributeSeeder;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * WP-2.9 leakage check (TESTING_STRATEGY §6.1 item 5, NFR-07). One supplier carries every kind of
 * Phase 2 private data (who saved, who appreciated, who curated, a signed-in customer's inquiry,
 * profile views). Every public endpoint and page is then read as a guest and as another customer:
 * no secret value and no private key may appear in any response.
 */
class Phase2LeakageApiTest extends TestCase
{
    use RefreshDatabase;

    private const SECRETS = [
        'owner-secret@example.test',
        'customer-secret@example.test',
        'admin-secret@example.test',
        'Secretowner Lastname',
        'Secretcustomer Lastname',
        'Secretadmin Lastname',
        'Secretinquirer Contact',
        'inquirer-secret@example.test',
        '09179990001',
        'SECRET-EVENT-DETAILS',
        'SECRET-REQUEST-NOTES',
        'reporter-secret@example.test',
        'SECRET-REPORT-DETAILS',
        'SECRET-RESOLUTION-NOTE',
        'SECRET-ADMIN-NOTE',
        'SECRET-MESSAGE-CUSTOMER',
        'SECRET-MESSAGE-SUPPLIER',
    ];

    /** Values the first customer may see about themselves, but only in their own /me responses. */
    private const OWN_VALUES = ['SECRET-RESOLUTION-NOTE', 'SECRET-ADMIN-NOTE', 'owner-secret@example.test', 'admin-secret@example.test', 'reporter-secret@example.test'];

    /** Internal keys that never appear even in the customer's own /me responses. */
    private const INTERNAL_KEYS = [
        'ip_hash', 'reporter_ip_hash', 'visitor_hash', 'spam_score', 'is_spam_flagged', 'outcome', 'admin_note', 'admin_notes',
        'resolution_note', 'resolved_by_user_id', 'reporter_user_id', 'customer_user_id', 'sender_user_id', 'user_id', 'consent_text_id', 'anonymized_at',
        'supplier_id', 'password', 'remember_token', 'google_id',
    ];

    /** Keys that must never appear in a public response, at any depth. */
    private const PRIVATE_KEYS = [
        'email', 'user_id', 'customer_user_id', 'curated_by_user_id', 'created_by_user_id', 'deleted_at',
        'contact_name', 'contact_email', 'contact_mobile', 'mobile_number', 'password', 'remember_token',
        'ip_hash', 'supplier_id', 'media_asset_id', 'members', 'inquiries', 'evidence', 'admin_notes',
        'admin_note', 'event_requests', 'consent_text_id',
        // WP-2.5, WP-2.8, WP-2.11 private columns.
        'reporter_email', 'reporter_user_id', 'reporter_ip_hash', 'resolution_note', 'resolved_by_user_id', 'visitor_hash',
        'spam_score', 'is_spam_flagged', 'outcome', 'budget', 'budget_total', 'anonymized_at', 'customer', 'reports', 'google_id',
        // WP-2.6 inquiry messages.
        'sender_user_id', 'sender_role', 'thread', 'messages',
    ];

    private Supplier $supplier;

    private PortfolioItem $photo;

    private User $customer;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class, SupplierCategorySeeder::class, CategoryAttributeSeeder::class, EventTypeSeeder::class, ConsentTextSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $city = new Location;
        $city->forceFill([
            'name' => 'City of Kabankalan', 'slug' => 'kabankalan-city', 'type' => LocationType::City,
            'is_active' => true, 'psgc_code' => '9920000000',
        ])->save();

        $owner = $this->user('supplier', 'owner-secret@example.test', 'Secretowner Lastname');
        $admin = $this->user('admin', 'admin-secret@example.test', 'Secretadmin Lastname');
        $customer = $this->user('customer', 'customer-secret@example.test', 'Secretcustomer Lastname');

        $this->supplier = Supplier::factory()->published()->create(['facebook_url' => 'https://www.facebook.com/leak.check.page']);
        $this->supplier->members()->attach($owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $this->supplier->categories()->attach(SupplierCategory::where('slug', 'photography')->value('id'), ['is_primary' => true, 'sort_order' => 0]);
        $this->supplier->serviceAreas()->attach($city->id);
        // Second and third categories carry service specs (rentals) and album tags (styling), WP-2.12/2.13.
        $this->supplier->categories()->attach(SupplierCategory::where('slug', 'rentals')->value('id'), ['is_primary' => false, 'sort_order' => 1]);
        $styling = SupplierCategory::where('slug', 'event-styling-florists')->firstOrFail();
        $this->supplier->categories()->attach($styling->id, ['is_primary' => false, 'sort_order' => 2]);

        $album = PortfolioAlbum::forceCreate([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'title' => 'Santos wedding', 'visibility' => 'visible',
            'supplier_category_id' => $styling->id,
        ]);
        $theme = CategoryAttribute::where('supplier_category_id', $styling->id)->where('key', 'theme')->firstOrFail();
        $album->tagOptions()->attach($theme->options()->where('key', 'rustic')->value('id'), ['category_attribute_id' => $theme->id]);
        $this->photo = $this->photo(['portfolio_album_id' => $album->id, 'curated_at' => now(), 'curated_by_user_id' => $admin->id]);

        // A guest reports the profile and opens Messenger (WP-2.11, WP-2.8).
        $this->postJson('/api/v1/reports', [
            'target_type' => 'supplier', 'target' => $this->supplier->slug, 'reason' => 'other',
            'details' => 'SECRET-REPORT-DETAILS', 'reporter_email' => 'reporter-secret@example.test',
        ])->assertStatus(202);
        $this->postJson("/api/v1/suppliers/{$this->supplier->slug}/contact-clicks")->assertNoContent();

        // The owner fills in category details, a service with specs and a video link, through the real endpoints.
        $business = "/api/v1/supplier/businesses/{$this->supplier->ulid}";
        $this->actingAs($owner)->putJson("{$business}/attributes", ['category' => 'photography', 'values' => ['style' => ['candid'], 'drone' => true]])->assertOk();
        $this->postJson("{$business}/services", ['category' => 'rentals', 'name' => 'Tiffany chairs', 'specs' => ['quantity' => 120]])->assertCreated();
        $this->postJson("{$business}/portfolio/videos", ['url' => 'https://youtu.be/dQw4w9WgXcQ', 'caption' => 'Same-day edit', 'rights_attested' => '1'])->assertCreated();

        // Private activity, through the real endpoints.
        $this->customer = $customer;
        $customer->interests()->attach(SupplierCategory::where('slug', 'photography')->value('id'));
        $this->actingAs($customer)->putJson("/api/v1/me/favorites/{$this->supplier->slug}")->assertNoContent();
        $this->putJson("/api/v1/me/appreciations/{$this->photo->ulid}")->assertSuccessful();
        $this->postJson("/api/v1/suppliers/{$this->supplier->slug}/inquiries", [
            'contact_name' => 'Secretinquirer Contact',
            'contact_email' => 'inquirer-secret@example.test',
            'contact_mobile' => '09179990001',
            'message' => 'SECRET-EVENT-DETAILS',
            'consent' => true,
        ])->assertCreated();
        $this->postJson('/api/v1/me/inquiries/'.SupplierInquiry::query()->sole()->ulid.'/messages', ['body' => 'SECRET-MESSAGE-CUSTOMER'])->assertCreated();
        // An event request (WP-2.5): no supplier and no public endpoint may show it in Phase 2.
        $this->postJson('/api/v1/me/event-requests', [
            'categories' => ['photography'], 'event_type' => 'wedding', 'event_date' => now()->addMonth()->toDateString(),
            'location' => 'kabankalan-city', 'guest_count' => 80, 'notes' => 'SECRET-REQUEST-NOTES', 'consent' => true,
        ])->assertCreated();
        $this->postJson("/api/v1/suppliers/{$this->supplier->slug}/views")->assertSuccessful();
        $this->postJson("/api/v1/portfolio/{$this->photo->ulid}/views")->assertSuccessful();
        $this->postJson('/api/v1/reports', ['target_type' => 'portfolio_item', 'target' => $this->photo->ulid, 'reason' => 'copyright'])->assertStatus(202);

        // The supplier marks the inquiry seen (customer notification); an admin closes the request and dismisses the guest's report.
        $this->actingAs($owner)->patchJson("{$business}/inquiries/".SupplierInquiry::query()->sole()->ulid, ['status' => 'viewed'])->assertOk();
        $this->postJson("{$business}/inquiries/".SupplierInquiry::query()->sole()->ulid.'/messages', ['body' => 'SECRET-MESSAGE-SUPPLIER'])->assertCreated();
        $this->actingAs($admin)->postJson('/api/v1/admin/event-requests/'.EventRequest::query()->sole()->ulid.'/close', ['note' => 'SECRET-ADMIN-NOTE'])->assertOk();
        $this->postJson('/api/v1/admin/reports/'.ContentReport::whereNull('reporter_user_id')->sole()->ulid.'/dismiss', ['note' => 'SECRET-RESOLUTION-NOTE'])->assertOk();
        // Start each test as a fresh browser: no guard user, no session.
        $this->app['auth']->forgetGuards();
        $this->flushSession();
    }

    private function user(string $role, string $email, string $name): User
    {
        $user = User::factory()->create(['email' => $email, 'name' => $name]);
        $user->assignRole($role);

        return $user->fresh();
    }

    private function photo(array $item = []): PortfolioItem
    {
        $ulid = (string) Str::ulid();
        $supplier = $this->supplier;
        $variant = fn (string $name, int $w) => ['disk' => 'public', 'path' => "suppliers/{$supplier->ulid}/portfolio/{$ulid}/{$name}.webp", 'width' => $w, 'height' => (int) ($w * 0.75), 'mime_type' => 'image/webp'];
        $asset = MediaAsset::forceCreate([
            'ulid' => $ulid, 'supplier_id' => $supplier->id, 'collection' => 'portfolio', 'disk' => 'local',
            'path' => "suppliers/{$supplier->ulid}/portfolio/{$ulid}/original.jpg", 'visibility' => 'public',
            'mime_type' => 'image/jpeg', 'size_bytes' => 1000, 'checksum_sha256' => str_repeat('a', 64),
            'variants' => ['card' => $variant('card', 800), 'large' => $variant('large', 1600)], 'processing_status' => 'ready',
        ]);

        return PortfolioItem::forceCreate(array_merge([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $supplier->id, 'media_asset_id' => $asset->id,
            'item_type' => 'image', 'visibility' => 'visible', 'moderation_status' => 'approved', 'rights_attested_at' => now(),
        ], $item));
    }

    /** @return list<string> */
    private function publicApiUrls(): array
    {
        $slug = $this->supplier->slug;

        return [
            '/api/v1/suppliers',
            "/api/v1/suppliers/{$slug}",
            '/api/v1/portfolio',
            '/api/v1/portfolio?curated=1',
            "/api/v1/portfolio?exclude_supplier={$slug}",
            '/api/v1/categories/photography/suppliers',
            '/api/v1/categories/photography/suppliers?guests=50&attr=style:candid,drone:yes',
            '/api/v1/suppliers?category=event-styling-florists&attr=theme:rustic',
            '/api/v1/portfolio?category=event-styling-florists&attr=theme:rustic',
            '/api/v1/locations/kabankalan-city/suppliers',
            '/api/v1/categories',
            '/api/v1/categories/photography',
            '/api/v1/locations',
            '/api/v1/locations/kabankalan-city',
            '/api/v1/event-types',
        ];
    }

    /** @param  list<string>  $secrets */
    private function assertNoSecrets(TestResponse $response, string $url, array $secrets = self::SECRETS): void
    {
        $body = (string) $response->getContent();
        foreach ($secrets as $secret) {
            $this->assertStringNotContainsStringIgnoringCase($secret, $body, "{$url} leaks a private value.");
        }
    }

    /**
     * @param  array<mixed>  $data
     * @param  list<string>  $keys
     */
    private function assertNoPrivateKeys(array $data, string $url, string $path = '', array $keys = self::PRIVATE_KEYS): void
    {
        foreach ($data as $key => $value) {
            // contact.email is the business's own public email (suppliers.public_email), shown by design.
            if (is_string($key) && ! str_ends_with("{$path}{$key}", 'contact.email')) {
                $this->assertNotContains($key, $keys, "{$url} has a private key at {$path}{$key}.");
            }
            if (is_array($value)) {
                $this->assertNoPrivateKeys($value, $url, "{$path}{$key}.", $keys);
            }
        }
    }

    public function test_fixture_reaches_the_public_responses(): void
    {
        // Guards against a vacuous pass: the supplier, its photo and its counters really are public.
        $this->getJson("/api/v1/suppliers/{$this->supplier->slug}")->assertOk()->assertJsonPath('data.slug', $this->supplier->slug);
        $this->getJson('/api/v1/portfolio?curated=1')->assertOk()->assertJsonCount(1, 'data');
        $this->assertSame(1, $this->photo->fresh()->appreciations_count);
        $this->assertSame(1, $this->supplier->favoritedBy()->count());
        $this->assertSame(1, $this->supplier->inquiries()->whereNotNull('customer_user_id')->count());
        $data = $this->getJson("/api/v1/suppliers/{$this->supplier->slug}")->json('data');
        $this->assertSame(['Rustic'], $data['albums'][0]['tags']);
        $this->assertNotEmpty($data['services'][0]['specs']);
        $this->assertContains('video_link', array_column($data['portfolio'], 'type'));
        $this->getJson('/api/v1/categories/photography/suppliers?attr=style:candid')->assertOk()->assertJsonCount(1, 'data');
        $this->assertSame(2, ContentReport::count());
        $this->assertSame(1, $this->customer->notifications()->where('data->type', 'inquiry.seen')->count());
    }

    public function test_public_api_leaks_nothing_to_guests(): void
    {
        foreach ($this->publicApiUrls() as $url) {
            $response = $this->getJson($url);
            $this->assertSame(200, $response->status(), $url.' '.$response->getContent());
            $this->assertNoSecrets($response, $url);
            $this->assertNoPrivateKeys($response->json(), $url);
        }
    }

    public function test_public_api_leaks_nothing_to_another_customer(): void
    {
        $this->actingAs($this->user('customer', 'other-customer@example.test', 'Other Customer'));
        foreach ($this->publicApiUrls() as $url) {
            $response = $this->getJson($url);
            $this->assertSame(200, $response->status(), $url.' '.$response->getContent());
            $this->assertNoSecrets($response, $url);
            $this->assertNoPrivateKeys($response->json(), $url);
        }
    }

    public function test_public_write_endpoints_answer_without_private_data(): void
    {
        $slug = $this->supplier->slug;
        foreach ([
            ['/api/v1/reports', ['target_type' => 'portfolio_item', 'target' => $this->photo->ulid, 'reason' => 'spam', 'reporter_email' => 'new-reporter@example.test']],
            ["/api/v1/suppliers/{$slug}/views", []],
            ["/api/v1/suppliers/{$slug}/contact-clicks", []],
            ["/api/v1/portfolio/{$this->photo->ulid}/views", []],
        ] as [$url, $body]) {
            $response = $this->postJson($url, $body);
            $this->assertContains($response->status(), [202, 204], $url);
            $this->assertNoSecrets($response, $url);
            $this->assertStringNotContainsString('new-reporter@example.test', (string) $response->getContent(), $url);
            $this->assertNoPrivateKeys($response->status() === 204 ? [] : $response->json(), $url);
        }
    }

    public function test_the_customers_own_lists_show_no_internal_fields(): void
    {
        $this->actingAs($this->customer);
        foreach (['/api/v1/me', '/api/v1/me/inquiries', '/api/v1/me/event-requests', '/api/v1/me/notifications', '/api/v1/me/favorites', '/api/v1/me/export'] as $url) {
            $response = $this->getJson($url)->assertOk();
            $this->assertNoSecrets($response, $url, self::OWN_VALUES);
            $this->assertNoPrivateKeys($response->json(), $url, keys: self::INTERNAL_KEYS);
        }
        $this->getJson('/api/v1/me/inquiries')->assertJsonPath('data.0.status', 'replied');
        $this->getJson('/api/v1/me/event-requests')->assertJsonPath('data.0.status', 'closed');
    }

    public function test_export_holds_every_kind_of_personal_data_the_account_has(): void
    {
        $data = $this->actingAs($this->customer)->getJson('/api/v1/me/export')->assertOk()->json('data');

        $this->assertSame('customer-secret@example.test', $data['account']['email']);
        $this->assertSame(['Photography'], $data['interests']);
        $this->assertSame([$this->supplier->slug], array_column($data['favorites'], 'slug'));
        $this->assertSame([$this->photo->ulid], array_column($data['appreciations'], 'photo_id'));
        $this->assertSame('SECRET-EVENT-DETAILS', $data['inquiries'][0]['message']);
        $this->assertSame(['SECRET-MESSAGE-CUSTOMER', 'SECRET-MESSAGE-SUPPLIER'], array_column($data['inquiries'][0]['messages'], 'body'));
        $this->assertSame('SECRET-REQUEST-NOTES', $data['event_requests'][0]['notes']);
        // Notifications (inquiry seen, new message, request closed) and the report the customer filed; not the guest's report.
        $this->assertEqualsCanonicalizing(['inquiry.seen', 'inquiry.reply', 'event_request.no_match', 'event_request.closed'], array_column($data['notifications'], 'type'));
        $this->assertCount(1, $data['content_reports']);
        $this->assertSame(['portfolio_item', $this->photo->ulid, 'copyright', 'customer-secret@example.test', 'open'], [
            $data['content_reports'][0]['target_type'], $data['content_reports'][0]['photo_id'], $data['content_reports'][0]['reason'],
            $data['content_reports'][0]['reporter_email'], $data['content_reports'][0]['status'],
        ]);
    }

    public function test_purge_removes_the_customer_from_reports_they_filed(): void
    {
        $this->actingAs($this->customer)->deleteJson('/api/v1/me', ['confirm' => true])->assertNoContent();
        $this->travel(31)->days();
        $this->artisan('account:purge-deleted')->assertSuccessful();

        $report = ContentReport::where('portfolio_item_id', $this->photo->id)->sole();
        $this->assertNull($report->reporter_user_id);
        $this->assertNull($report->reporter_email);
        // The guest's report is not the account's, so it is kept as filed.
        $this->assertSame('reporter-secret@example.test', ContentReport::whereNull('portfolio_item_id')->value('reporter_email'));
    }

    public function test_public_pages_leak_nothing(): void
    {
        $this->withoutVite();
        foreach (['/', "/suppliers/{$this->supplier->slug}", '/categories/photography', '/locations/kabankalan-city', '/about'] as $url) {
            $this->assertNoSecrets($this->get($url)->assertOk(), $url);
        }
    }

    public function test_another_customer_sees_none_of_the_first_customers_lists(): void
    {
        $this->actingAs($this->user('customer', 'other-customer@example.test', 'Other Customer'));
        $this->getJson('/api/v1/me/favorites')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/me/inquiries')->assertOk()->assertJsonCount(0, 'data');
        $thread = $this->getJson('/api/v1/me/inquiries/'.SupplierInquiry::query()->sole()->ulid.'/messages')->assertNotFound();
        $this->assertNoSecrets($thread, 'inquiry messages');
        $this->getJson('/api/v1/me/event-requests')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/me/notifications')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/me/notifications/unread-count')->assertOk()->assertJsonPath('data.unread', 0);
        $ownerNotice = $this->supplier->members()->sole()->notifications()->value('id');
        $this->postJson("/api/v1/me/notifications/{$ownerNotice}/read")->assertNotFound();
        $export = $this->getJson('/api/v1/me/export')->assertOk();
        $this->assertNoSecrets($export, '/api/v1/me/export');
        $this->assertSame([], $export->json('data.favorites'));
        $this->assertSame([], $export->json('data.event_requests'));
    }

    public function test_supplier_owner_never_sees_event_requests(): void
    {
        $this->actingAs($this->supplier->members()->sole());
        $ulid = $this->supplier->ulid;
        foreach (['', '/inquiries', '/stats', '/entitlements', '/portfolio', '/services', '/packages'] as $path) {
            $response = $this->getJson("/api/v1/supplier/businesses/{$ulid}{$path}")->assertOk();
            $this->assertStringNotContainsString('SECRET-REQUEST-NOTES', (string) $response->getContent(), $path);
        }
        $this->getJson('/api/v1/me/event-requests')->assertForbidden();
    }

    public function test_supplier_notifications_carry_no_inquiry_or_request_details(): void
    {
        $this->actingAs($this->supplier->members()->sole());
        $response = $this->getJson('/api/v1/me/notifications')->assertOk()->assertJsonCount(2, 'data');
        $this->assertEqualsCanonicalizing(['inquiry.received', 'inquiry.message'], $response->json('data.*.type'));
        $this->assertNoSecrets($response, '/api/v1/me/notifications');
        $this->assertNoPrivateKeys($response->json(), '/api/v1/me/notifications');
    }
}
