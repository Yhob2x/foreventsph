<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Models\AuditLog;
use App\Models\EventType;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierSlugRedirect;
use App\Models\User;
use App\Support\Suppliers\FacebookMessengerUrl;
use Database\Seeders\CategoryAttributeSeeder;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

class SupplierProfileApiTest extends TestCase
{
    use PublicPortfolioFixtures;
    use RefreshDatabase;

    private User $owner;

    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SupplierCategorySeeder::class, EventTypeSeeder::class, SubscriptionCatalogueSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);

        // Fake PSGC codes (99…) — tests never depend on real location data (KI-008).
        $province = $this->location('Negros Occidental', 'negros-occidental', LocationType::Province);
        foreach (['kabankalan-city' => 'City of Kabankalan', 'himamaylan-city' => 'City of Himamaylan',
            'ilog' => 'Ilog', 'cauayan' => 'Cauayan'] as $slug => $name) {
            $this->location($name, $slug, $slug === 'kabankalan-city' || $slug === 'himamaylan-city' ? LocationType::City : LocationType::Municipality, $province);
        }
        $this->location('Hinoba-an', 'hinoba-an', LocationType::Municipality, $province, active: false);

        [$this->owner, $this->supplier] = $this->ownerWithBusiness('Test Supplier One');
    }

    private function location(string $name, string $slug, LocationType $type, ?Location $parent = null, bool $active = true): Location
    {
        static $code = 9900000000;
        $location = new Location;
        $location->forceFill([
            'name' => $name, 'slug' => $slug, 'type' => $type, 'is_active' => $active,
            'psgc_code' => (string) $code++, 'parent_id' => $parent?->id, 'province_id' => $parent?->id,
        ])->save();

        return $location;
    }

    /** @return array{User, Supplier} */
    private function ownerWithBusiness(string $name, SupplierMemberRole $role = SupplierMemberRole::Owner): array
    {
        $user = User::factory()->create();
        $user->assignRole('supplier');
        $supplier = Supplier::factory()->create(['name' => $name]);
        $supplier->members()->attach($user->id, ['role' => $role->value, 'accepted_at' => now()]);

        return [$user, $supplier];
    }

    private function url(string $suffix = ''): string
    {
        return '/api/v1/supplier/businesses/'.$this->supplier->ulid.$suffix;
    }

    // ---------- access ----------

    public function test_guests_customers_and_non_members_cannot_reach_a_business(): void
    {
        $this->getJson($this->url())->assertUnauthorized();

        [$stranger] = $this->ownerWithBusiness('Test Supplier Two');
        $this->actingAs($stranger)->getJson($this->url())->assertNotFound()->assertJsonPath('error.code', 'NOT_FOUND');
        $this->actingAs($stranger)->patchJson($this->url(), ['name' => 'Hijacked'])->assertNotFound();
        $this->actingAs($stranger)->putJson($this->url('/categories'), ['categories' => ['catering']])->assertNotFound();
        $this->actingAs($stranger)->deleteJson($this->url(), ['confirm_name' => 'Test Supplier One'])->assertNotFound();

        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $this->actingAs($admin)->getJson($this->url())->assertForbidden();

        $this->assertSame('Test Supplier One', $this->supplier->fresh()->name);
    }

    public function test_index_lists_only_my_businesses(): void
    {
        $this->ownerWithBusiness('Test Supplier Two');

        $this->actingAs($this->owner)->getJson('/api/v1/supplier/businesses')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $this->supplier->ulid)
            ->assertJsonPath('data.0.role', 'owner')
            ->assertJsonPath('data.0.status', 'draft');
    }

    public function test_show_returns_the_profile_with_completeness_and_no_internal_fields(): void
    {
        $response = $this->actingAs($this->owner)->getJson($this->url())->assertOk()
            ->assertJsonPath('data.id', $this->supplier->ulid)
            ->assertJsonPath('data.role', 'owner')
            ->assertJsonPath('data.completeness.score', 0)
            ->assertJsonCount(10, 'data.completeness.missing');

        foreach (['status_reason', 'created_by_user_id', 'views_30d', 'id_numeric'] as $hidden) {
            $this->assertArrayNotHasKey($hidden, $response->json('data'));
        }
    }

    // ---------- profile ----------

    public function test_member_updates_the_profile_and_contact_details_are_normalised(): void
    {
        $this->actingAs($this->owner)->patchJson($this->url(), [
            'name' => '  Test Supplier Renamed ',
            'tagline' => 'Weddings and debuts',
            'description' => str_repeat('We cover events across southern Negros. ', 3),
            'base_location' => 'kabankalan-city',
            'public_email' => 'Hello@Example.TEST',
            'public_phone' => '0917 123 4567',
            'facebook_url' => 'https://www.facebook.com/testsupplier',
            'website_url' => '',
            'years_in_business' => 4,
            'status' => 'published',
            'completeness_score' => 100,
        ])->assertOk()
            ->assertJsonPath('data.name', 'Test Supplier Renamed')
            ->assertJsonPath('data.public_email', 'hello@example.test')
            ->assertJsonPath('data.public_phone', '+639171234567')
            ->assertJsonPath('data.website_url', null)
            ->assertJsonPath('data.base_location.slug', 'kabankalan-city')
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.completeness.score', 32);

        $this->assertSame(32, $this->supplier->fresh()->completeness_score);

        $log = AuditLog::where('action', 'supplier.updated')->sole();
        $this->assertContains('public_phone', $log->changes['fields']);
        $this->assertStringNotContainsString('9171234567', json_encode($log->changes));
    }

    public function test_profile_validation_messages(): void
    {
        $this->actingAs($this->owner)->patchJson($this->url(), [
            'name' => 'x',
            'public_phone' => '12345',
            'facebook_url' => 'https://evil.example/page',
            'instagram_url' => 'http://instagram.com/x',
            'base_location' => 'hinoba-an',
            'years_in_business' => 300,
        ])->assertUnprocessable()
            ->assertJsonPath('error.details.name.0', 'Enter at least 2 characters.')
            ->assertJsonPath('error.details.public_phone.0', 'Enter a Philippine number, for example 0917 123 4567.')
            ->assertJsonPath('error.details.facebook_url.0', 'Enter the full link to your page on Facebook, starting with https://.')
            ->assertJsonPath('error.details.base_location.0', 'Choose a place from the list.')
            ->assertJsonPath('error.details.years_in_business.0', 'Enter a number from 0 to 100.')
            ->assertJsonStructure(['error' => ['details' => ['instagram_url']]]);
    }

    public function test_social_links_with_a_login_or_a_port_are_refused(): void
    {
        foreach (['https://user:pw@instagram.com/x', 'https://instagram.com:8443/x', 'https://instagram.com@evil.example/x'] as $url) {
            $this->actingAs($this->owner)->patchJson($this->url(), ['instagram_url' => $url])
                ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['instagram_url']]]);
        }
        $this->patchJson($this->url(), ['instagram_url' => 'https://www.instagram.com/x'])->assertOk();
    }

    public function test_slug_change_creates_a_redirect_and_going_back_removes_it(): void
    {
        $old = $this->supplier->slug;

        $this->actingAs($this->owner)->patchJson($this->url(), ['slug' => 'lens-and-light'])
            ->assertOk()->assertJsonPath('data.slug', 'lens-and-light');
        $this->assertDatabaseHas('supplier_slug_redirects', ['old_slug' => $old, 'supplier_id' => $this->supplier->id]);

        $this->actingAs($this->owner)->patchJson($this->url(), ['slug' => $old])->assertOk();
        $this->assertDatabaseMissing('supplier_slug_redirects', ['old_slug' => $old]);
        $this->assertDatabaseHas('supplier_slug_redirects', ['old_slug' => 'lens-and-light']);

        // Another supplier's slug or redirect cannot be taken.
        [, $other] = $this->ownerWithBusiness('Test Supplier Two');
        $this->actingAs($this->owner)->patchJson($this->url(), ['slug' => $other->slug])
            ->assertUnprocessable()->assertJsonPath('error.details.slug.0', 'This web address is already taken. Try another one.');
        SupplierSlugRedirect::forceCreate(['old_slug' => 'taken-by-redirect', 'supplier_id' => $other->id]);
        $this->actingAs($this->owner)->patchJson($this->url(), ['slug' => 'taken-by-redirect'])->assertUnprocessable();
        $this->actingAs($this->owner)->patchJson($this->url(), ['slug' => 'Bad Slug'])->assertUnprocessable();
    }

    public function test_suspended_business_cannot_be_edited(): void
    {
        $this->supplier->forceFill(['status' => SupplierStatus::Suspended])->save();

        $this->actingAs($this->owner)->patchJson($this->url(), ['tagline' => 'New'])
            ->assertStatus(409)->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');
        $this->actingAs($this->owner)->putJson($this->url('/categories'), ['categories' => ['catering']])->assertStatus(409);
    }

    public function test_saving_an_unchanged_profile_does_not_count_as_activity(): void
    {
        $this->actingAs($this->owner)->patchJson($this->url(), ['tagline' => 'Weddings and debuts'])->assertOk();
        $first = $this->supplier->fresh()->last_activity_at;
        $this->assertNotNull($first);

        $this->travel(2)->days();
        $this->actingAs($this->owner)->patchJson($this->url(), ['tagline' => 'Weddings and debuts'])->assertOk();
        $this->assertEquals($first, $this->supplier->fresh()->last_activity_at);

        $this->travel(2)->days();
        $this->actingAs($this->owner)->patchJson($this->url(), ['tagline' => 'Weddings, debuts and reunions'])->assertOk();
        $this->assertTrue($this->supplier->fresh()->last_activity_at->greaterThan($first));
    }

    public function test_saving_the_same_categories_places_event_types_or_details_is_not_activity(): void
    {
        $this->seed(CategoryAttributeSeeder::class);
        $eventType = EventType::query()->where('is_active', true)->value('slug');
        $saves = [
            '/categories' => ['categories' => ['photography', 'catering']],
            '/service-areas' => ['service_areas' => ['kabankalan-city']],
            '/event-types' => ['event_types' => [$eventType]],
            '/attributes' => ['category' => 'catering', 'values' => ['cuisine' => ['filipino', 'chinese']]],
        ];
        foreach ($saves as $path => $body) {
            $this->actingAs($this->owner)->putJson($this->url($path), $body)->assertOk();
        }
        $first = $this->supplier->fresh()->last_activity_at;
        $entries = AuditLog::query()->count();

        $this->travel(2)->days();
        foreach ($saves as $path => $body) {
            $this->actingAs($this->owner)->putJson($this->url($path), $body)->assertOk();
            $this->assertEquals($first, $this->supplier->fresh()->last_activity_at, $path);
        }
        $this->assertSame($entries, AuditLog::query()->count());

        // Another order is a change: the first category is the primary one.
        $this->actingAs($this->owner)->putJson($this->url('/categories'), ['categories' => ['catering', 'photography']])
            ->assertOk()->assertJsonPath('data.categories.0.slug', 'catering');
        $this->assertTrue($this->supplier->fresh()->last_activity_at->greaterThan($first));
        $this->travel(1)->days();
        $before = $this->supplier->fresh()->last_activity_at;
        $this->actingAs($this->owner)->putJson($this->url('/attributes'), ['category' => 'catering', 'values' => ['cuisine' => ['chinese']]])->assertOk();
        $this->assertTrue($this->supplier->fresh()->last_activity_at->greaterThan($before));
    }

    // ---------- selections ----------

    public function test_categories_are_replaced_and_the_first_is_primary(): void
    {
        $this->actingAs($this->owner)->putJson($this->url('/categories'), ['categories' => ['catering', 'Photography']])
            ->assertOk()
            ->assertJsonPath('data.categories.0.slug', 'catering')
            ->assertJsonPath('data.categories.0.is_primary', true)
            ->assertJsonPath('data.categories.1.slug', 'photography')
            ->assertJsonPath('data.categories.1.is_primary', false);

        $this->actingAs($this->owner)->putJson($this->url('/categories'), ['categories' => ['videography']])
            ->assertOk()->assertJsonCount(1, 'data.categories');

        $this->actingAs($this->owner)->putJson($this->url('/categories'), ['categories' => []])
            ->assertUnprocessable()->assertJsonPath('error.details.categories.0', 'Choose at least one category.');
        $this->actingAs($this->owner)->putJson($this->url('/categories'), ['categories' => ['no-such-category']])
            ->assertUnprocessable()->assertJsonPath('error.details.categories.0', 'Choose categories from the list.');
        $this->actingAs($this->owner)->putJson($this->url('/categories'), ['categories' => ['catering', 'catering']])
            ->assertUnprocessable();
        $this->actingAs($this->owner)->putJson($this->url('/categories'), [
            'categories' => ['photography', 'videography', 'catering', 'venues', 'cakes-desserts', 'hair-makeup'],
        ])->assertUnprocessable()->assertJsonPath('error.details.categories.0', 'Choose up to 5 categories.');
    }

    public function test_service_areas_respect_the_free_plan_limit_and_active_negros_places(): void
    {
        $this->actingAs($this->owner)->putJson($this->url('/service-areas'), [
            'service_areas' => ['kabankalan-city', 'ilog', 'negros-occidental'],
        ])->assertOk()->assertJsonCount(3, 'data.service_areas');

        $this->actingAs($this->owner)->putJson($this->url('/service-areas'), [
            'service_areas' => ['kabankalan-city', 'ilog', 'cauayan', 'himamaylan-city'],
        ])->assertUnprocessable()
            ->assertJsonPath('error.details.service_areas.0', 'Your current plan allows up to 3 service areas.');
        $this->assertSame(3, $this->supplier->serviceAreas()->count());

        $this->actingAs($this->owner)->putJson($this->url('/service-areas'), ['service_areas' => ['hinoba-an']])
            ->assertUnprocessable()->assertJsonPath('error.details.service_areas.0', 'Choose places from the list.');

        $this->actingAs($this->owner)->getJson($this->url('/entitlements'))->assertOk()
            ->assertJsonPath('data.plan.code', 'free')
            ->assertJsonPath('data.limits.service_areas.max', 3)
            ->assertJsonPath('data.limits.service_areas.used', 3)
            ->assertJsonPath('data.limits.portfolio_photos.max', 12)
            ->assertJsonPath('data.features.featured_eligible', false);
    }

    public function test_after_a_downgrade_saved_areas_over_the_limit_stay_but_new_ones_cannot_be_added(): void
    {
        // Saved while on a bigger plan; the Free limit is 3.
        $over = Location::query()->whereIn('slug', ['kabankalan-city', 'ilog', 'cauayan', 'himamaylan-city', 'negros-occidental'])->pluck('id');
        $this->supplier->serviceAreas()->sync($over->all());
        $put = fn (array $slugs) => $this->actingAs($this->owner)->putJson($this->url('/service-areas'), ['service_areas' => $slugs]);

        $put(['kabankalan-city', 'ilog', 'cauayan', 'himamaylan-city', 'negros-occidental'])->assertOk(); // keeping is fine
        $put(['kabankalan-city', 'ilog', 'cauayan', 'himamaylan-city'])->assertOk()->assertJsonCount(4, 'data.service_areas'); // removing is fine
        $put(['kabankalan-city', 'ilog', 'cauayan', 'negros-occidental'])->assertUnprocessable() // a swap adds one
            ->assertJsonPath('error.details.service_areas.0', 'Your current plan allows up to 3 service areas.');
        $this->assertSame(4, $this->supplier->allServiceAreas()->count());
        $this->assertSame(3, $this->supplier->serviceAreas()->count()); // the fourth is hidden by the plan (BR-062)
        $put(['kabankalan-city', 'negros-occidental'])->assertOk(); // under the limit again, anything goes
    }

    public function test_refresh_completeness_command_fixes_stored_scores_without_marking_activity(): void
    {
        $this->supplier->forceFill(['completeness_score' => 100, 'last_activity_at' => '2026-01-01 00:00:00'])->saveQuietly();

        $this->artisan('suppliers:refresh-completeness')->assertSuccessful();

        $fresh = $this->supplier->fresh();
        $this->assertSame(0, $fresh->completeness_score);
        $this->assertSame('2026-01-01', $fresh->last_activity_at->toDateString());
    }

    public function test_event_types_can_be_set_and_cleared(): void
    {
        $this->actingAs($this->owner)->putJson($this->url('/event-types'), ['event_types' => ['wedding', 'debut']])
            ->assertOk()->assertJsonCount(2, 'data.event_types');
        $this->actingAs($this->owner)->putJson($this->url('/event-types'), ['event_types' => []])
            ->assertOk()->assertJsonCount(0, 'data.event_types');
        $this->actingAs($this->owner)->putJson($this->url('/event-types'), [])->assertUnprocessable();

        $this->assertSame(2, AuditLog::where('action', 'supplier.event_types_replaced')->count());
    }

    public function test_full_profile_reaches_100_percent_and_becomes_publicly_eligible_once_published(): void
    {
        $this->actingAs($this->owner)->patchJson($this->url(), [
            'tagline' => 'Weddings and debuts',
            'description' => str_repeat('We cover events across southern Negros. ', 3),
            'base_location' => 'kabankalan-city',
            'public_phone' => '09171234567',
            'facebook_url' => 'https://www.facebook.com/testsupplier',
        ])->assertOk();
        $this->actingAs($this->owner)->putJson($this->url('/categories'), ['categories' => ['photography']])->assertOk();
        $this->actingAs($this->owner)->putJson($this->url('/service-areas'), ['service_areas' => ['kabankalan-city']])->assertOk();
        $this->actingAs($this->owner)->putJson($this->url('/event-types'), ['event_types' => ['wedding']])->assertOk();
        $this->actingAs($this->owner)->postJson($this->url('/services'), [
            'category' => 'photography', 'name' => 'Wedding photography',
        ])->assertCreated();
        $this->actingAs($this->owner)->getJson($this->url())->assertOk()->assertJsonPath('data.completeness.score', 78)
            ->assertJsonPath('data.completeness.missing', [
                ['key' => 'photos', 'label' => 'Add at least 3 photos to your portfolio'],
                ['key' => 'logo', 'label' => 'Add your logo'],
            ]);
        $photos = collect(range(1, 3))->map(fn () => $this->publicPhoto($this->supplier));
        $this->supplier->forceFill(['logo_media_asset_id' => $photos[0]->media_asset_id])->save();
        $this->actingAs($this->owner)->getJson($this->url())
            ->assertOk()->assertJsonPath('data.completeness.score', 100)->assertJsonCount(0, 'data.completeness.missing');

        // Still a draft: not public until an admin approves it (WP-1.8).
        $this->getJson('/api/v1/categories/photography')->assertNotFound();
        $this->supplier->forceFill(['status' => SupplierStatus::Published, 'published_at' => now()])->save();
        $this->getJson('/api/v1/categories/photography')->assertOk()->assertJsonPath('data.published_supplier_count', 1);
    }

    // ---------- create and delete ----------

    public function test_verified_supplier_can_add_another_business_but_unverified_cannot(): void
    {
        $this->actingAs($this->owner)->postJson('/api/v1/supplier/businesses', ['name' => 'Test Supplier Second Brand'])
            ->assertCreated()
            ->assertJsonPath('data.show_address', false)
            ->assertJsonPath('data.slug', 'test-supplier-second-brand')
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.role', 'owner');

        $unverified = User::factory()->unverified()->create();
        $unverified->assignRole('supplier');
        $this->actingAs($unverified)->postJson('/api/v1/supplier/businesses', ['name' => 'Another'])
            ->assertForbidden()->assertJsonPath('error.code', 'EMAIL_NOT_VERIFIED');
    }

    public function test_business_limit_per_account(): void
    {
        for ($i = 2; $i <= 5; $i++) {
            $this->actingAs($this->owner)->postJson('/api/v1/supplier/businesses', ['name' => "Test Brand {$i}"])->assertCreated();
        }

        $this->actingAs($this->owner)->postJson('/api/v1/supplier/businesses', ['name' => 'Test Brand 6'])
            ->assertStatus(409)->assertJsonPath('error.code', 'BUSINESS_LIMIT_REACHED');
    }

    public function test_a_page_link_with_a_number_is_accepted_and_a_group_link_is_refused(): void
    {
        $save = fn (string $url) => $this->actingAs($this->owner)->patchJson($this->url(), ['facebook_url' => $url]);

        $save('https://www.facebook.com/profile.php?id=100012345678')->assertOk()
            ->assertJsonPath('data.facebook_url', 'https://www.facebook.com/profile.php?id=100012345678');
        $save('https://www.facebook.com/groups/602500000000000/user/100012345678/')->assertUnprocessable()
            ->assertJsonPath('error.details.facebook_url.0', FacebookMessengerUrl::GROUP);
        $save('https://www.facebook.com/share/abc123')->assertUnprocessable()
            ->assertJsonPath('error.details.facebook_url.0', FacebookMessengerUrl::SHARE);
        $save('https://www.facebook.com/photo.php?fbid=1')->assertUnprocessable()
            ->assertJsonPath('error.details.facebook_url.0', FacebookMessengerUrl::INVALID);
    }

    public function test_only_the_owner_can_delete_and_must_confirm_the_name(): void
    {
        $staff = User::factory()->create();
        $staff->assignRole('supplier');
        $this->supplier->members()->attach($staff->id, ['role' => SupplierMemberRole::Staff->value, 'accepted_at' => now()]);

        $this->actingAs($staff)->getJson($this->url())->assertOk()->assertJsonPath('data.role', 'staff');
        $this->actingAs($staff)->deleteJson($this->url(), ['confirm_name' => 'Test Supplier One'])->assertForbidden();

        $this->actingAs($this->owner)->deleteJson($this->url(), ['confirm_name' => 'wrong'])
            ->assertUnprocessable()->assertJsonPath('error.details.confirm_name.0', 'The name does not match. Type it exactly as shown.');

        $this->actingAs($this->owner)->deleteJson($this->url(), ['confirm_name' => 'test supplier one'])->assertNoContent();
        $this->assertSoftDeleted($this->supplier);
        $this->actingAs($this->owner)->getJson($this->url())->assertNotFound();
        $this->assertSame(1, AuditLog::where('action', 'supplier.deleted')->count());
    }

    public function test_a_published_business_cannot_remove_its_facebook_page(): void
    {
        $this->supplier->forceFill([
            'status' => SupplierStatus::Published, 'published_at' => now(),
            'facebook_url' => 'https://www.facebook.com/testsupplier',
        ])->save();

        $this->actingAs($this->owner)->patchJson($this->url(), ['facebook_url' => ''])
            ->assertUnprocessable()->assertJsonValidationErrors('facebook_url', 'error.details');
        $this->assertSame('https://www.facebook.com/testsupplier', $this->supplier->fresh()->facebook_url);
    }
}
