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

    public function test_the_start_time_reaches_the_supplier_and_another_time_is_another_inquiry(): void
    {
        $this->seed(RoleSeeder::class);
        $owner = User::factory()->create();
        $owner->assignRole('supplier');
        $this->supplier->members()->attach($owner->id, ['role' => 'owner', 'accepted_at' => now()]);
        $inquiry = $this->payload(['event_date' => now()->addMonth()->toDateString(), 'event_time' => '09:05']);
        $this->postJson($this->url(), $inquiry)->assertCreated();
        $this->postJson($this->url(), $inquiry)->assertOk();
        $this->postJson($this->url(), ['event_time' => '18:00'] + $inquiry)->assertCreated();
        $this->postJson($this->url(), ['event_time' => '9am'] + $inquiry)->assertJsonValidationErrors('event_time', 'error.details');
        $times = $this->switchTo($owner)->getJson("/api/v1/supplier/businesses/{$this->supplier->ulid}/inquiries")->assertOk()->json('data.*.event.time');
        $this->assertEqualsCanonicalizing(['09:05', '18:00'], $times);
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

    private function url(?Supplier $supplier = null): string
    {
        return '/api/v1/suppliers/'.($supplier ?? $this->supplier)->slug.'/inquiries';
    }

    /** Another person's request: the guards remember who the last one was. */
    private function switchTo(?User $user): static
    {
        $this->app['auth']->forgetGuards();

        return $user === null ? $this : $this->actingAs($user);
    }

    private function customer(): User
    {
        $this->seed(RoleSeeder::class);

        return tap(User::factory()->create(), fn (User $user) => $user->assignRole('customer'));
    }

    private function otherSupplier(): Supplier
    {
        $other = Supplier::factory()->published()->create(['facebook_url' => 'https://www.facebook.com/other.event.page']);
        $other->categories()->attach($this->supplier->categories()->value('supplier_categories.id'), ['is_primary' => true, 'sort_order' => 0]);
        $other->serviceAreas()->attach($this->supplier->serviceAreas()->value('locations.id'));

        return $other;
    }

    /** BR-112: 30 an hour for all guests on one address, and a signed-in customer there is not held back by them. */
    public function test_guests_share_thirty_an_hour_per_address_and_a_customer_there_is_not_affected(): void
    {
        for ($n = 0; $n < 30; $n++) {
            $this->postJson($this->url(), $this->payload())->assertCreated();
        }
        $refused = $this->postJson($this->url(), $this->payload())->assertTooManyRequests()->assertJsonPath('error.code', 'RATE_LIMITED');
        $this->assertSame('Many inquiries were sent from your internet connection in the last hour. You can send another one in 60 minutes. Or sign in with Google to send yours now.', $refused->json('error.message'));
        $this->assertSame(3600, $refused->json('error.details.retry_after_seconds'));
        $this->assertDatabaseCount('supplier_inquiries', 30);

        // Another address, and a signed-in customer on the full one.
        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.9'])->postJson($this->url(), $this->payload())->assertCreated();
        $this->withServerVariables(['REMOTE_ADDR' => '127.0.0.1'])->switchTo($this->customer())->postJson($this->url(), $this->payload())->assertCreated();

        $this->switchTo(null);
        $this->travel(61)->minutes();
        $this->postJson($this->url(), $this->payload())->assertCreated();
    }

    public function test_a_customer_sends_five_an_hour_from_any_address_and_others_on_it_are_free(): void
    {
        $customer = $this->customer();
        foreach (range(1, 5) as $n) {
            $this->withServerVariables(['REMOTE_ADDR' => "203.0.113.{$n}"])->switchTo($customer)->postJson($this->url(), $this->payload())->assertCreated();
            $this->travel(1)->minutes();
        }
        $refused = $this->switchTo($customer)->postJson($this->url($this->otherSupplier()), $this->payload())->assertTooManyRequests();
        $this->assertSame('You have sent 5 inquiries in the last hour. You can send another one in 55 minutes.', $refused->json('error.message'));

        // Same address, another account and a guest.
        $this->switchTo($this->customer())->postJson($this->url(), $this->payload())->assertCreated();
        $this->switchTo(null);
        $this->postJson($this->url(), $this->payload())->assertCreated();

        // The first one leaves the hour, so there is room for exactly one.
        $this->travel(55)->minutes();
        $this->switchTo($customer)->postJson($this->url(), $this->payload())->assertCreated();
        $this->switchTo($customer)->postJson($this->url(), $this->payload())->assertTooManyRequests();
    }

    public function test_one_guest_contact_reaches_five_suppliers_an_hour_and_one_supplier_three_times_a_day(): void
    {
        $same = fn (int $n) => $this->payload(['contact_email' => $n % 2 ? 'Same@Example.test' : 'same@example.test', 'message' => "Question {$n}"]);
        foreach (range(1, 3) as $n) {
            $this->postJson($this->url(), $same($n))->assertCreated();
        }
        $this->assertStringStartsWith('You have sent this supplier 3 inquiries in the last 24 hours. You can send another one in about 24 hours.',
            $this->postJson($this->url(), $same(4))->assertTooManyRequests()->json('error.message'));
        $this->postJson($this->url($this->otherSupplier()), $same(5))->assertCreated();
        $this->postJson($this->url($this->otherSupplier()), $same(6))->assertCreated();
        $this->assertStringStartsWith('You have sent 5 inquiries in the last hour.',
            $this->postJson($this->url($this->otherSupplier()), $same(7))->assertTooManyRequests()->json('error.message'));
        $this->postJson($this->url(), $this->payload())->assertCreated(); // somebody else
    }

    public function test_a_mobile_number_counts_the_same_however_it_is_typed(): void
    {
        $send = fn (string $mobile, string $message) => $this->postJson($this->url(), $this->payload(['contact_email' => null, 'contact_mobile' => $mobile, 'message' => $message]));
        $send('0917 123 4567', 'Question 1')->assertCreated();
        $send('+63 917 123 4567', 'Question 1')->assertOk(); // the same message again
        $send('917-123-4567+', 'Question 2')->assertCreated();
        $send('+63 (0)917 123 4567', 'Question 3')->assertCreated();
        $send('0063 917 123 4567', 'Question 4')->assertTooManyRequests();
        $this->assertSame(['09171234567'], SupplierInquiry::query()->distinct()->pluck('contact_mobile')->all());

        $send('+1 415 555 0100', 'From abroad')->assertCreated();
        $send('+960 771 2345', 'From abroad')->assertCreated(); // not 0960 771 2345
        $this->assertDatabaseHas('supplier_inquiries', ['contact_mobile' => '+14155550100']);
        $this->assertDatabaseHas('supplier_inquiries', ['contact_mobile' => '+9607712345']);
    }

    /** BR-120: a double click or a retry after a lost answer. */
    public function test_the_same_inquiry_sent_again_is_saved_once(): void
    {
        $this->seed(RoleSeeder::class);
        $owner = User::factory()->create();
        $this->supplier->members()->attach($owner->id, ['role' => 'owner', 'accepted_at' => now()]);
        $inquiry = $this->payload(['event_date' => now()->addMonth()->toDateString(), 'guest_count' => 80, 'budget' => 15000.5, 'contact_mobile' => '0917 123 4567']);

        $first = $this->postJson($this->url(), $inquiry)->assertCreated()->json('data');
        $this->travel(5)->minutes();
        $this->assertSame($first, $this->postJson($this->url(), $inquiry)->assertOk()->json('data'));
        $this->assertDatabaseCount('supplier_inquiries', 1);
        $this->assertSame(1, $owner->notifications()->count());

        // Another supplier, a changed detail, another person: all real inquiries.
        $this->postJson($this->url($this->otherSupplier()), $inquiry)->assertCreated();
        $this->postJson($this->url(), ['guest_count' => 90] + $inquiry)->assertCreated();
        $this->postJson($this->url(), ['contact_email' => 'other@example.test', 'contact_mobile' => null] + $inquiry)->assertCreated();
        $this->assertDatabaseCount('supplier_inquiries', 4);
    }

    public function test_a_repeat_after_a_day_or_after_the_supplier_closed_it_is_a_new_inquiry(): void
    {
        $inquiry = $this->payload();
        $this->postJson($this->url(), $inquiry)->assertCreated();
        SupplierInquiry::query()->update(['status' => 'closed']);
        $this->postJson($this->url(), $inquiry)->assertCreated();
        $this->travel(25)->hours();
        $this->postJson($this->url(), $inquiry)->assertCreated();
        $this->assertDatabaseCount('supplier_inquiries', 3);
    }

    public function test_repeating_the_last_allowed_inquiry_is_answered_and_a_guest_never_gets_a_customers_inquiry(): void
    {
        $customer = $this->customer();
        foreach (range(1, 4) as $n) {
            $this->switchTo($customer)->postJson($this->url(), $this->payload())->assertCreated();
        }
        $last = $this->payload();
        $id = $this->postJson($this->url(), $last)->assertCreated()->json('data.id');
        $this->postJson($this->url(), $last)->assertOk()->assertJsonPath('data.id', $id);

        $this->switchTo(null);
        $this->assertNotSame($id, $this->postJson($this->url(), $last)->assertCreated()->json('data.id'));
    }

    public function test_bursts_are_stopped_before_the_form_is_read(): void
    {
        $this->switchTo($this->customer());
        for ($n = 0; $n < 20; $n++) {
            $this->postJson($this->url(), [])->assertUnprocessable();
        }
        $this->postJson($this->url(), [])->assertTooManyRequests()->assertHeader('Retry-After');
        $this->assertDatabaseCount('supplier_inquiries', 0);
    }

    public function test_an_email_address_without_a_full_domain_is_refused(): void
    {
        $this->postJson($this->url(), $this->payload(['contact_email' => 'ana@gmail']))->assertUnprocessable()->assertJsonValidationErrors('contact_email', 'error.details');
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
        $this->switchTo(null); // the API guard keeps the first user of a test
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
