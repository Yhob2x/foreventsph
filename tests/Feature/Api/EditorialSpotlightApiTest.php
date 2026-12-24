<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Models\AuditLog;
use App\Models\EditorialPick;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Services\Suppliers\EditorialSpotlightService;
use App\Services\Suppliers\SupplierProfileService;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Editorial spotlight (recognition audit R-3): team picks, labeled, never plan-gated, reason audited. */
class EditorialSpotlightApiTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private Location $city;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class, SupplierCategorySeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $this->admin = User::factory()->create();
        $this->admin->assignRole('admin');
        $this->city = new Location;
        $this->city->forceFill(['name' => 'City of Kabankalan', 'slug' => 'kabankalan-city', 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9910000001'])->save();
    }

    private function publicSupplier(array $attributes = []): Supplier
    {
        $supplier = Supplier::factory()->published()->create($attributes);
        $supplier->categories()->attach(SupplierCategory::where('slug', 'photography')->value('id'), ['is_primary' => true, 'sort_order' => 0]);
        $supplier->serviceAreas()->attach($this->city->id);

        return $supplier;
    }

    private function pick(Supplier $supplier, array $overrides = [])
    {
        return $this->actingAs($this->admin)->postJson('/api/v1/admin/spotlight', array_merge([
            'supplier' => $supplier->slug, 'kind' => 'supplier_of_the_week',
            'starts_at' => now()->subMinute()->toIso8601String(), 'ends_at' => now()->addWeek()->toIso8601String(),
            'reason' => 'Clear, recent wedding work.',
        ], $overrides));
    }

    public function test_a_free_plan_supplier_can_be_picked_and_shows_labeled_with_the_reason_audited(): void
    {
        $supplier = $this->publicSupplier();
        $this->pick($supplier)->assertCreated()->assertJsonPath('data.label', 'Supplier of the week');

        $this->getJson('/api/v1/spotlight')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.label', 'Supplier of the week')
            ->assertJsonPath('data.0.supplier.slug', $supplier->slug);
        $log = AuditLog::where('action', 'spotlight.created')->sole();
        $this->assertSame('Clear, recent wedding work.', $log->reason);
        $this->assertSame($this->admin->id, $log->actor_user_id);
    }

    public function test_a_pick_needs_a_reason_a_public_business_and_a_free_place(): void
    {
        $this->pick($this->publicSupplier(), ['reason' => 'ok'])->assertUnprocessable();
        $this->pick(Supplier::factory()->create())->assertUnprocessable()->assertJsonPath('error.details.supplier.0', 'Only a published business can be spotlighted.');

        $first = $this->publicSupplier();
        $this->pick($first)->assertCreated();
        $this->pick($first)->assertUnprocessable();
        $this->pick($this->publicSupplier())->assertCreated();
        $this->pick($this->publicSupplier())->assertCreated();
        $this->pick($this->publicSupplier())->assertUnprocessable();
    }

    public function test_a_new_supplier_spotlight_is_only_for_recently_published_businesses(): void
    {
        $old = $this->publicSupplier(['published_at' => now()->subDays(120)]);
        $this->pick($old, ['kind' => 'new_supplier'])->assertUnprocessable();
        $this->pick($this->publicSupplier(['published_at' => now()->subDays(10)]), ['kind' => 'new_supplier'])->assertCreated()
            ->assertJsonPath('data.label', 'New supplier spotlight');
    }

    public function test_ending_a_pick_needs_a_reason_and_hides_it_and_an_unpublished_business_drops_out(): void
    {
        $supplier = $this->publicSupplier();
        $id = $this->pick($supplier)->assertCreated()->json('data.id');

        $this->actingAs($this->admin)->postJson("/api/v1/admin/spotlight/{$id}/end", [])->assertUnprocessable();
        $this->actingAs($this->admin)->postJson("/api/v1/admin/spotlight/{$id}/end", ['reason' => 'Supplier asked to stop.'])->assertOk();
        $this->getJson('/api/v1/spotlight')->assertOk()->assertJsonCount(0, 'data');
        $this->assertSame('Supplier asked to stop.', AuditLog::where('action', 'spotlight.ended')->sole()->reason);

        $other = $this->publicSupplier();
        $this->pick($other)->assertCreated();
        $other->forceFill(['status' => 'unpublished'])->save();
        $this->getJson('/api/v1/spotlight')->assertOk()->assertJsonCount(0, 'data');
        $this->assertSame(2, EditorialPick::count());
    }

    public function test_a_deleted_business_ends_its_picks_and_the_admin_list_stays_open(): void
    {
        $supplier = $this->publicSupplier();
        $this->pick($supplier)->assertCreated();
        $later = ['starts_at' => now()->addDays(10)->toIso8601String(), 'ends_at' => now()->addDays(12)->toIso8601String()];
        $this->pick($supplier, $later)->assertCreated();
        $this->pick($this->publicSupplier(), $later)->assertCreated();
        $this->pick($this->publicSupplier(), $later)->assertCreated();
        $this->pick($this->publicSupplier(), $later)->assertUnprocessable();

        app(SupplierProfileService::class)->delete($supplier, $this->admin);
        $this->actingAs($this->admin)->getJson('/api/v1/admin/spotlight')->assertOk()->assertJsonCount(2, 'data');
        $this->assertSame(['The business was deleted.'], AuditLog::where('action', 'spotlight.ended')->pluck('reason')->unique()->all());
        $this->pick($this->publicSupplier(), $later)->assertCreated(); // the place in 10 days is free again
    }

    public function test_the_admin_list_tells_which_picks_do_not_show(): void
    {
        [$shown, $offline, $gone] = [$this->publicSupplier(), $this->publicSupplier(), $this->publicSupplier()];
        foreach ([$shown, $offline, $gone] as $supplier) {
            $this->pick($supplier)->assertCreated();
        }
        $offline->forceFill(['status' => 'unpublished'])->save();
        $gone->delete(); // a pick left open before deleting ended it

        $rows = $this->actingAs($this->admin)->getJson('/api/v1/admin/spotlight')->assertOk()->json('data');
        $this->assertEquals([$shown->name => true, $offline->name => false, $gone->name => false],
            collect($rows)->mapWithKeys(fn (array $row) => [$row['supplier']['name'] => $row['showing']])->all());
        $this->assertCount(1, app(EditorialSpotlightService::class)->live());
        $this->getJson('/api/v1/spotlight')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_only_admins_manage_the_spotlight(): void
    {
        $supplier = $this->publicSupplier();
        $this->postJson('/api/v1/admin/spotlight', [])->assertUnauthorized();
        $user = User::factory()->create();
        $user->assignRole('supplier');
        $this->actingAs($user)->postJson('/api/v1/admin/spotlight', ['supplier' => $supplier->slug])->assertForbidden();
        $this->actingAs($user)->getJson('/api/v1/admin/spotlight')->assertForbidden();
    }
}
