<?php

namespace Tests\Concerns;

use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\Location;
use App\Models\PlatformSetting;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\PlatformSettingSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Support\Facades\DB;

/** Shared fixtures for matching and lead inbox tests (WP-3.1, WP-3.2): call setUpMatching() in setUp(). */
trait MatchingFixtures
{
    protected User $customer;

    protected Location $town;

    protected Location $province;

    protected Location $otherTown;

    protected function setUpMatching(): void
    {
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class, SupplierCategorySeeder::class, ConsentTextSeeder::class, EventTypeSeeder::class, PlatformSettingSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $this->province = Location::create(['name' => 'Negros Occidental', 'slug' => 'negros-occidental', 'type' => LocationType::Province, 'is_active' => true, 'psgc_code' => '9910000001']);
        $this->town = Location::create(['name' => 'City of Kabankalan', 'slug' => 'kabankalan-city', 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9910000002', 'parent_id' => $this->province->id, 'province_id' => $this->province->id]);
        $this->otherTown = Location::create(['name' => 'Himamaylan', 'slug' => 'himamaylan', 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9910000003', 'parent_id' => $this->province->id, 'province_id' => $this->province->id]);
        $this->customer = $this->user('customer', 'bea-secret@example.test', 'Bea Secret');
    }

    protected function user(string $role, string $email, string $name = 'Test User'): User
    {
        $user = User::factory()->withTwoFactor()->create(['email' => $email, 'name' => $name]);
        $user->assignRole($role);

        return $user->fresh();
    }

    /** A matchable supplier by default: published, verified, Facebook link, photography, serves Kabankalan. */
    protected function supplier(string $name, array $attributes = [], array $categories = ['photography'], ?array $areas = null): Supplier
    {
        $supplier = Supplier::factory()->published()->create($attributes + ['name' => $name, 'verification_status' => 'verified', 'completeness_score' => 50]);
        foreach ($categories as $i => $slug) {
            $supplier->categories()->attach(SupplierCategory::where('slug', $slug)->value('id'), ['is_primary' => $i === 0, 'sort_order' => $i]);
        }
        $supplier->serviceAreas()->attach($areas ?? [$this->town->id]);
        if (isset($attributes['min_package_price'])) {
            $this->package($supplier, ['price_type' => 'fixed', 'price_from' => $attributes['min_package_price']]);
        }

        return $supplier;
    }

    protected function member(Supplier $supplier, string $email): User
    {
        $owner = $this->user('supplier', $email);
        $supplier->members()->attach($owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);

        return $owner;
    }

    private int $submitted = 0;

    /** Each request differs in its notes: the same one again would be answered with the first (BR-120). */
    protected function submit(array $overrides = []): EventRequest
    {
        $id = $this->actingAs($this->customer)->postJson('/api/v1/me/event-requests', array_merge([
            'categories' => ['photography'],
            'event_type' => 'birthday',
            'event_date' => now()->addMonths(2)->toDateString(),
            'location' => 'kabankalan-city',
            'guest_count' => 100,
            'budget_total' => 30000,
            'notes' => 'SECRET-REQUEST-NOTES'.str_repeat('.', $this->submitted++),
            'consent' => true,
        ], $overrides))->assertCreated()->json('data.id');

        return EventRequest::where('ulid', $id)->sole();
    }

    /** @return list<string> supplier names that received the request */
    protected function recipients(EventRequest $request): array
    {
        return LeadDistribution::where('event_request_id', $request->id)->orderBy('id')->get()->map(fn ($lead) => Supplier::find($lead->supplier_id)->name)->all();
    }

    protected function setting(string $key, mixed $value): void
    {
        PlatformSetting::where('setting_key', $key)->update(['value' => json_encode($value)]);
    }

    protected function package(Supplier $supplier, array $attributes): void
    {
        DB::table('supplier_packages')->insert(['ulid' => strtolower((string) str()->ulid()), 'supplier_id' => $supplier->id, 'name' => 'Package', 'is_active' => true, 'created_at' => now(), 'updated_at' => now()] + $attributes);
    }
}
