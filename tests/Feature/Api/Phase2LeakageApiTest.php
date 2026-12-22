<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Models\Location;
use App\Models\MediaAsset;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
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
    ];

    /** Keys that must never appear in a public response, at any depth. */
    private const PRIVATE_KEYS = [
        'email', 'user_id', 'customer_user_id', 'curated_by_user_id', 'created_by_user_id', 'deleted_at',
        'contact_name', 'contact_email', 'contact_mobile', 'mobile_number', 'password', 'remember_token',
        'ip_hash', 'supplier_id', 'media_asset_id', 'members', 'inquiries', 'evidence', 'admin_notes',
        'admin_note', 'event_requests', 'consent_text_id',
    ];

    private Supplier $supplier;

    private PortfolioItem $photo;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class, SupplierCategorySeeder::class, EventTypeSeeder::class, ConsentTextSeeder::class]);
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

        $album = PortfolioAlbum::forceCreate([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'title' => 'Santos wedding', 'visibility' => 'visible',
        ]);
        $this->photo = $this->photo(['portfolio_album_id' => $album->id, 'curated_at' => now(), 'curated_by_user_id' => $admin->id]);

        // Private activity, through the real endpoints.
        $this->actingAs($customer)->putJson("/api/v1/me/favorites/{$this->supplier->slug}")->assertNoContent();
        $this->putJson("/api/v1/me/appreciations/{$this->photo->ulid}")->assertSuccessful();
        $this->postJson("/api/v1/suppliers/{$this->supplier->slug}/inquiries", [
            'contact_name' => 'Secretinquirer Contact',
            'contact_email' => 'inquirer-secret@example.test',
            'contact_mobile' => '09179990001',
            'message' => 'SECRET-EVENT-DETAILS',
            'consent' => true,
        ])->assertCreated();
        // An event request (WP-2.5): no supplier and no public endpoint may show it in Phase 2.
        $this->postJson('/api/v1/me/event-requests', [
            'categories' => ['photography'], 'event_type' => 'wedding', 'event_date' => now()->addMonth()->toDateString(),
            'location' => 'kabankalan-city', 'guest_count' => 80, 'notes' => 'SECRET-REQUEST-NOTES', 'consent' => true,
        ])->assertCreated();
        $this->postJson("/api/v1/suppliers/{$this->supplier->slug}/views")->assertSuccessful();
        $this->postJson("/api/v1/portfolio/{$this->photo->ulid}/views")->assertSuccessful();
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
            '/api/v1/locations/kabankalan-city/suppliers',
            '/api/v1/categories',
            '/api/v1/categories/photography',
            '/api/v1/locations',
            '/api/v1/locations/kabankalan-city',
            '/api/v1/event-types',
        ];
    }

    private function assertNoSecrets(TestResponse $response, string $url): void
    {
        $body = (string) $response->getContent();
        foreach (self::SECRETS as $secret) {
            $this->assertStringNotContainsStringIgnoringCase($secret, $body, "{$url} leaks a private value.");
        }
    }

    /** @param  array<mixed>  $data */
    private function assertNoPrivateKeys(array $data, string $url, string $path = ''): void
    {
        foreach ($data as $key => $value) {
            // contact.email is the business's own public email (suppliers.public_email), shown by design.
            if (is_string($key) && ! str_ends_with("{$path}{$key}", 'contact.email')) {
                $this->assertNotContains($key, self::PRIVATE_KEYS, "{$url} has a private key at {$path}{$key}.");
            }
            if (is_array($value)) {
                $this->assertNoPrivateKeys($value, $url, "{$path}{$key}.");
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
        $response = $this->getJson('/api/v1/me/notifications')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.type', 'inquiry.received');
        $this->assertNoSecrets($response, '/api/v1/me/notifications');
        $this->assertNoPrivateKeys($response->json(), '/api/v1/me/notifications');
    }
}
