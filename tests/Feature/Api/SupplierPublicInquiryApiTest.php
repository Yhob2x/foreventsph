<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Models\ConsentText;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierInquiry;
use App\Models\SupplierPackage;
use App\Models\SupplierService;
use App\Models\User;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\TestCase;

class SupplierPublicInquiryApiTest extends TestCase
{
    use RefreshDatabase;

    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([SupplierCategorySeeder::class, ConsentTextSeeder::class]);
        $category = SupplierCategory::where('slug', 'photography')->firstOrFail();
        $province = Location::create([
            'name' => 'Negros Occidental', 'slug' => 'negros-occidental',
            'type' => LocationType::Province, 'is_active' => true, 'psgc_code' => '9910000001',
        ]);
        $city = Location::create([
            'name' => 'City of Kabankalan', 'slug' => 'kabankalan-city',
            'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9910000002',
            'parent_id' => $province->id, 'province_id' => $province->id,
        ]);
        $this->supplier = Supplier::factory()->published()->create([
            'facebook_url' => 'https://www.facebook.com/test.event.page',
        ]);
        $this->supplier->categories()->attach($category->id, ['is_primary' => true, 'sort_order' => 0]);
        $this->supplier->serviceAreas()->attach($city->id);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'contact_name' => 'Sample Customer',
            'contact_email' => fake()->unique()->safeEmail(), // a guest must leave one; unique, so only the tests about it meet the limit per contact
            'message' => 'I would like to ask about your event packages.',
            'consent' => true,
        ], $overrides);
    }

    public function test_guest_can_submit_inquiry_without_email_verification_and_get_messenger_destination(): void
    {
        $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload())
            ->assertCreated()
            ->assertJsonPath('data.saved', true)
            ->assertJsonPath('data.supplier_name', $this->supplier->name)
            ->assertJsonPath('data.messenger_url', 'https://m.me/test.event.page');

        $this->assertDatabaseHas('supplier_inquiries', [
            'supplier_id' => $this->supplier->id,
            'contact_name' => 'Sample Customer',
            'contact_verified_at' => null,
            'status' => 'new',
            'is_spam_flagged' => false,
        ]);
    }

    public function test_the_chosen_package_is_saved_unless_a_service_has_the_same_name(): void
    {
        $package = SupplierPackage::forceCreate(['supplier_id' => $this->supplier->id, 'name' => 'Wedding coverage']);
        SupplierPackage::forceCreate(['supplier_id' => $this->supplier->id, 'name' => 'Photo booth']);
        SupplierService::forceCreate(['supplier_id' => $this->supplier->id, 'supplier_category_id' => $this->supplier->categories()->value('supplier_categories.id'), 'name' => 'Photo booth']);
        foreach (['Wedding coverage' => $package->id, 'Photo booth' => null] as $interest => $id) {
            $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload(['interest' => $interest]))->assertCreated();
            $this->assertSame($id, SupplierInquiry::latest('id')->first()->supplier_package_id);
        }
    }

    public function test_a_member_cannot_send_an_inquiry_to_their_own_business(): void
    {
        $member = User::factory()->create();
        $this->supplier->members()->attach($member->id, ['role' => 'editor', 'accepted_at' => now()]);

        $this->actingAs($member)->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload())
            ->assertUnprocessable();
        $this->assertDatabaseCount('supplier_inquiries', 0);
    }

    public function test_message_is_optional_and_a_listed_service_is_recorded(): void
    {
        $this->supplier->services()->create([
            'supplier_category_id' => SupplierCategory::where('slug', 'photography')->value('id'),
            'name' => 'Wedding photography',
            'is_active' => true,
        ]);

        $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload([
            'message' => null,
            'interest' => 'Wedding photography',
        ]))->assertCreated();

        $this->assertDatabaseHas('supplier_inquiries', [
            'supplier_id' => $this->supplier->id,
            'message' => 'Interested in: Wedding photography',
        ]);

        $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload(['interest' => 'Something else']))
            ->assertUnprocessable()
            ->assertJsonPath('error.details.interest.0', 'Choose a service or package this supplier offers.');
    }

    public function test_guest_inquiry_captures_versioned_consent_and_optional_contact_details(): void
    {
        $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload([
            'contact_email' => ' PERSON@example.test ',
            'contact_mobile' => '09171234567',
        ]))->assertCreated();

        $this->assertDatabaseHas('supplier_inquiries', [
            'supplier_id' => $this->supplier->id,
            'contact_email' => 'person@example.test',
            'contact_mobile' => '09171234567',
            'consent_text_id' => ConsentText::where('consent_key', 'inquiry.share_with_supplier')->value('id'),
        ]);
    }

    public function test_profile_and_non_page_facebook_urls_are_not_guessed_as_messenger_links(): void
    {
        $this->supplier->forceFill(['facebook_url' => 'https://www.facebook.com/groups/602500000000000/user/100012345678/'])->save();

        $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload())
            ->assertUnprocessable();

        $this->assertDatabaseCount('supplier_inquiries', 0);
    }

    public function test_an_inquiry_to_a_page_without_a_username_opens_messenger_by_number(): void
    {
        $this->supplier->forceFill(['facebook_url' => 'https://www.facebook.com/profile.php?id=100012345678'])->save();

        $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload())
            ->assertCreated()->assertJsonPath('data.messenger_url', 'https://m.me/100012345678');
    }

    public function test_spam_heuristic_flags_suspicious_message_and_excludes_it_from_supplier_inbox(): void
    {
        $message = 'Visit https://spam.example and https://another.example '.str_repeat('x', 12);

        $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload([
            'message' => $message,
        ]))->assertCreated()->assertJsonPath('data.spam_flagged', true);

        $this->assertDatabaseHas('supplier_inquiries', [
            'supplier_id' => $this->supplier->id,
            'is_spam_flagged' => true,
            'contact_verified_at' => null,
        ]);
    }

    public function test_public_inquiry_requires_explicit_consent_and_does_not_store_when_missing(): void
    {
        $payload = $this->payload();
        unset($payload['consent']);

        $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $payload)
            ->assertUnprocessable()->assertJsonPath('error.details.consent.0', 'The consent field must be accepted.');

        $this->assertDatabaseCount('supplier_inquiries', 0);
    }

    public function test_refused_forms_do_not_use_up_the_hourly_limit(): void
    {
        for ($attempt = 0; $attempt < 6; $attempt++) {
            $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', [...$this->payload(), 'contact_name' => ''])
                ->assertUnprocessable();
        }

        $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload())->assertCreated();
    }

    public function test_ip_rate_limit_rejects_the_sixth_submission_in_one_hour(): void
    {
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload())
                ->assertCreated();
        }

        $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload())
            ->assertTooManyRequests();

        $this->assertDatabaseCount('supplier_inquiries', 5);
    }

    public function test_the_contact_and_ip_limits_hold_without_the_route_limiter(): void
    {
        $url = '/api/v1/suppliers/'.$this->supplier->slug.'/inquiries';
        // A request sent while another is still running: the route limiter has not counted the first one yet.
        $this->withoutMiddleware(ThrottleRequests::class);
        foreach (range(1, 3) as $n) {
            $this->postJson($url, $this->payload(['contact_email' => 'Same@Example.test']))->assertCreated();
        }
        $this->postJson($url, $this->payload(['contact_email' => 'same@example.test']))->assertTooManyRequests()->assertJsonPath('error.code', 'RATE_LIMITED');
        $this->postJson($url, $this->payload())->assertCreated();
        $this->postJson($url, $this->payload())->assertCreated();
        $this->postJson($url, $this->payload())->assertTooManyRequests(); // sixth from this IP
        $this->assertDatabaseCount('supplier_inquiries', 5);
        $this->travel(61)->minutes();
        $this->postJson($url, $this->payload())->assertCreated();
    }

    public function test_a_wrong_mobile_number_gets_an_example(): void
    {
        $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload(['contact_mobile' => '0917/1234567']))
            ->assertUnprocessable()->assertJsonPath('error.details.contact_mobile.0', 'Enter a mobile number like 0917 123 4567.');
    }

    public function test_a_guest_must_leave_a_mobile_number_or_an_email_and_a_customer_need_not(): void
    {
        $url = '/api/v1/suppliers/'.$this->supplier->slug.'/inquiries';
        $needed = 'Add your mobile number or email, so the supplier can reply.';
        $this->postJson($url, $this->payload(['contact_email' => ' ']))->assertUnprocessable()->assertJsonPath('error.details.contact_mobile.0', $needed);
        $this->postJson($url, $this->payload(['contact_email' => null, 'contact_mobile' => '-------']))->assertUnprocessable();
        $this->assertDatabaseCount('supplier_inquiries', 0);
        $this->postJson($url, $this->payload(['contact_email' => null, 'contact_mobile' => '0917 123 4567']))->assertCreated();
        $this->postJson($url, $this->payload())->assertCreated();

        $this->seed(RoleSeeder::class);
        // A supplier or admin account has no Messages as a customer, so it is asked like a guest.
        $supplier = User::factory()->create();
        $supplier->assignRole('supplier');
        $this->actingAs($supplier)->postJson($url, $this->payload(['contact_email' => null]))->assertUnprocessable()->assertJsonPath('error.details.contact_mobile.0', $needed);
        $this->app['auth']->forgetGuards(); // the API guard keeps the first user of a test
        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $this->actingAs($customer->fresh())->postJson($url, $this->payload(['contact_email' => null]))->assertCreated();
    }

    public function test_inactive_or_unpublished_supplier_cannot_receive_public_inquiries(): void
    {
        $this->supplier->forceFill(['status' => 'draft'])->save();

        $this->postJson('/api/v1/suppliers/'.$this->supplier->slug.'/inquiries', $this->payload())
            ->assertNotFound();

        $this->assertDatabaseCount('supplier_inquiries', 0);
    }
}
