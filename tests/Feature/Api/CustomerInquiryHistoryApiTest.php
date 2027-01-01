<?php

namespace Tests\Feature\Api;

use App\Enums\InquiryOutcome;
use App\Enums\InquiryStatus;
use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierInquiry;
use App\Models\User;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\TestCase;

/**
 * WP-2.6 (R-4): a signed-in customer's inquiry history, export and the Q-05 purge rule.
 */
class CustomerInquiryHistoryApiTest extends TestCase
{
    use RefreshDatabase;

    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SupplierCategorySeeder::class, ConsentTextSeeder::class, EventTypeSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $this->withoutMiddleware(ThrottleRequests::class); // several inquiries per test
        $province = Location::create([
            'name' => 'Negros Occidental', 'slug' => 'negros-occidental',
            'type' => LocationType::Province, 'is_active' => true, 'psgc_code' => '9910000001',
        ]);
        $city = Location::create([
            'name' => 'City of Kabankalan', 'slug' => 'kabankalan-city',
            'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9910000002',
            'parent_id' => $province->id, 'province_id' => $province->id,
        ]);
        $this->supplier = Supplier::factory()->published()->create(['facebook_url' => 'https://www.facebook.com/test.event.page']);
        $this->supplier->categories()->attach(SupplierCategory::where('slug', 'photography')->value('id'), ['is_primary' => true, 'sort_order' => 0]);
        $this->supplier->serviceAreas()->attach($city->id);
    }

    private function customer(string $email = 'bea@example.test'): User
    {
        $user = User::factory()->create(['email' => $email]);
        $user->assignRole('customer');

        return $user->fresh();
    }

    private function send(array $overrides = []): void
    {
        $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', array_merge([
            'contact_name' => 'Bea Santos',
            'contact_mobile' => '09171234567',
            'event_type' => 'wedding',
            'event_date' => now()->addMonth()->toDateString(),
            'guest_count' => 120,
            'budget' => 50000,
            'message' => 'Do you have a package for 120 guests?',
            'consent' => true,
        ], $overrides))->assertCreated();
        $this->travel(1)->days(); // past the limits per connection and per contact
    }

    public function test_signed_in_customer_inquiry_is_linked_and_guest_inquiry_is_not(): void
    {
        $this->send(['contact_name' => 'Guest Person']);
        $this->assertNull(SupplierInquiry::where('contact_name', 'Guest Person')->value('customer_user_id'));

        $customer = $this->customer();
        $this->actingAs($customer);
        $this->send();
        $this->assertSame($customer->id, SupplierInquiry::where('contact_name', 'Bea Santos')->value('customer_user_id'));
    }

    public function test_supplier_only_account_inquiry_is_not_linked(): void
    {
        $owner = User::factory()->create();
        $owner->assignRole('supplier');
        $this->actingAs($owner);
        $this->send(['contact_name' => 'Supplier Person']);
        $this->assertNull(SupplierInquiry::where('contact_name', 'Supplier Person')->value('customer_user_id'));
    }

    public function test_guest_gets_401(): void
    {
        $this->getJson('/api/v1/me/inquiries')->assertUnauthorized();
    }

    public function test_history_lists_only_own_rows_with_mapped_status_and_allowlisted_fields(): void
    {
        $bea = $this->customer();
        $other = $this->customer('other@example.test');
        $this->actingAs($bea);
        $this->send(['contact_name' => 'Other Person']);
        // Re-assigned in the DB: the test app keeps the first resolved sanctum user across requests.
        SupplierInquiry::where('contact_name', 'Other Person')->update(['customer_user_id' => $other->id]);
        $this->send();
        $this->send(['message' => 'Second', 'event_type' => null, 'event_date' => null]);
        $this->send(['message' => 'Third']);
        $this->send(['message' => 'Fourth']);
        $this->send(['message' => str_repeat('a', 12).' http://x.test http://y.test']); // repeats and links: spam-flagged

        $rows = SupplierInquiry::where('customer_user_id', $bea->id)->orderBy('id')->get();
        $rows[1]->forceFill(['status' => InquiryStatus::Viewed])->save();
        $rows[2]->forceFill(['status' => InquiryStatus::Responded])->save();
        $rows[3]->forceFill(['status' => InquiryStatus::Closed, 'outcome' => InquiryOutcome::Booked])->save();
        $this->assertTrue($rows[4]->is_spam_flagged);
        $rows[4]->forceFill(['status' => InquiryStatus::Viewed])->save();

        $response = $this->getJson('/api/v1/me/inquiries')->assertOk()
            ->assertJsonCount(5, 'data')
            ->assertJsonPath('meta.total', 5)
            ->assertJsonPath('meta.per_page', 20);

        $byId = collect($response->json('data'))->keyBy('id');
        $this->assertSame(['sent', 'seen', 'replied', 'closed', 'sent'], $rows->map(fn ($r) => $byId[$r->ulid]['status'])->all());
        $first = $byId[$rows[0]->ulid];
        $this->assertSame(['id', 'supplier', 'event_type', 'event_date', 'event_time', 'created_at', 'message', 'status', 'thread', 'full_package'], array_keys($first));
        $this->assertNull($first['full_package']);
        $this->assertSame(['name', 'slug', 'logo_url'], array_keys($first['supplier']));
        $this->assertSame($this->supplier->slug, $first['supplier']['slug']);
        $this->assertSame('Wedding', $first['event_type']);
        $this->assertNull($byId[$rows[1]->ulid]['event_type']);

        $json = $response->getContent();
        foreach (['ip_hash', 'spam', 'outcome', 'booked', 'contact', 'Other Person', 'customer_user_id'] as $leak) {
            $this->assertStringNotContainsString($leak, $json);
        }
    }

    public function test_supplier_no_longer_listed_shows_name_only(): void
    {
        $this->actingAs($this->customer());
        $this->send();
        $this->supplier->forceFill(['status' => SupplierStatus::Suspended])->save();

        $this->getJson('/api/v1/me/inquiries')->assertOk()
            ->assertJsonPath('data.0.supplier.name', $this->supplier->name)
            ->assertJsonPath('data.0.supplier.slug', null)
            ->assertJsonPath('data.0.supplier.logo_url', null);
    }

    public function test_export_includes_my_inquiries(): void
    {
        $bea = $this->customer();
        $this->actingAs($bea);
        $this->send();

        $this->getJson('/api/v1/me/export')->assertOk()
            ->assertJsonCount(1, 'data.inquiries')
            ->assertJsonPath('data.inquiries.0.supplier', $this->supplier->name)
            ->assertJsonPath('data.inquiries.0.event_type', 'Wedding')
            ->assertJsonPath('data.inquiries.0.guest_count', 120)
            ->assertJsonPath('data.inquiries.0.budget', '50000.00')
            ->assertJsonPath('data.inquiries.0.message', 'Do you have a package for 120 guests?')
            ->assertJsonPath('data.inquiries.0.status', 'new')
            ->assertJsonMissingPath('data.inquiries.0.ip_hash');
    }

    public function test_purge_clears_the_link_and_the_supplier_keeps_the_inquiry(): void
    {
        $bea = $this->customer();
        $this->actingAs($bea);
        $this->send();
        $this->deleteJson('/api/v1/me', ['confirm' => true])->assertNoContent();

        $this->travel(31)->days();
        $this->artisan('account:purge-deleted')->assertSuccessful();

        $inquiry = SupplierInquiry::firstOrFail();
        $this->assertNull($inquiry->customer_user_id);

        $owner = User::factory()->create();
        $owner->assignRole('supplier');
        $this->supplier->members()->attach($owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $this->actingAs($owner)->getJson('/api/v1/supplier/businesses/'.$this->supplier->ulid.'/inquiries')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $inquiry->ulid)
            ->assertJsonMissingPath('data.0.customer_user_id');
    }
}
