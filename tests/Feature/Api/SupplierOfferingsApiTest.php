<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\AuditLog;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierService;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SupplierOfferingsApiTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Supplier $supplier;

    private SupplierCategory $category;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SupplierCategorySeeder::class, SubscriptionCatalogueSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);

        $this->category = SupplierCategory::where('slug', 'photography')->firstOrFail();
        $this->owner = User::factory()->create();
        $this->owner->assignRole('supplier');
        $this->supplier = Supplier::factory()->create(['name' => 'Test Supplier One']);
        $this->supplier->members()->attach($this->owner->id, [
            'role' => SupplierMemberRole::Owner->value,
            'accepted_at' => now(),
        ]);
        $this->supplier->categories()->attach($this->category->id, ['is_primary' => true, 'sort_order' => 0]);
    }

    private function url(string $suffix): string
    {
        return '/api/v1/supplier/businesses/'.$this->supplier->ulid.'/'.$suffix;
    }

    public function test_a_service_accepts_per_set_and_per_trip_and_refuses_an_unknown_unit(): void
    {
        foreach (['per_set', 'per_trip'] as $unit) {
            $this->actingAs($this->owner)->postJson($this->url('services'), [
                'category' => 'photography', 'name' => "Priced {$unit}", 'price_from' => '1500.00', 'price_unit' => $unit,
            ])->assertCreated()->assertJsonPath('data.price_unit', $unit);
        }
        $this->actingAs($this->owner)->postJson($this->url('services'), [
            'category' => 'photography', 'name' => 'Priced per week', 'price_from' => '1500.00', 'price_unit' => 'per_week',
        ])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['price_unit']]]);
    }

    public function test_supplier_can_create_list_update_and_soft_delete_a_service(): void
    {
        $created = $this->actingAs($this->owner)->postJson($this->url('services'), [
            'category' => 'photography',
            'name' => 'Wedding photography',
            'description' => 'Coverage for wedding ceremonies and receptions.',
            'price_from' => '12000.00',
            'price_unit' => 'per_event',
        ])->assertCreated()
            ->assertJsonPath('data.name', 'Wedding photography')
            ->assertJsonPath('data.category.slug', 'photography')
            ->assertJsonPath('data.price_from', '12000.00')
            ->assertJsonPath('data.price_unit', 'per_event');

        $serviceId = $created->json('data.id');
        $this->getJson($this->url('services'))->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $serviceId);

        $this->patchJson($this->url('services/'.$serviceId), [
            'name' => 'Wedding and event photography',
            'is_active' => false,
        ])->assertOk()
            ->assertJsonPath('data.name', 'Wedding and event photography')
            ->assertJsonPath('data.is_active', false);

        $service = SupplierService::where('ulid', $serviceId)->firstOrFail();
        $this->deleteJson($this->url('services/'.$serviceId))->assertNoContent();
        $this->assertSoftDeleted('supplier_services', ['id' => $service->id]);
        $this->assertSame(1, AuditLog::where('action', 'supplier.service.created')->count());
        $this->assertSame(1, AuditLog::where('action', 'supplier.service.updated')->count());
        $this->assertSame(1, AuditLog::where('action', 'supplier.service.deleted')->count());
    }

    public function test_service_price_fields_can_be_cleared_explicitly(): void
    {
        $service = $this->actingAs($this->owner)->postJson($this->url('services'), [
            'category' => 'photography',
            'name' => 'Wedding photography',
            'price_from' => '12000.00',
            'price_to' => '15000.00',
            'price_unit' => 'per_event',
        ])->assertCreated()->json('data.id');

        $this->patchJson($this->url('services/'.$service), [
            'price_from' => null,
            'price_to' => null,
            'price_unit' => null,
        ])->assertOk()
            ->assertJsonPath('data.price_from', null)
            ->assertJsonPath('data.price_to', null)
            ->assertJsonPath('data.price_unit', null);
    }

    public function test_service_category_must_be_active_and_assigned_to_the_business(): void
    {
        $this->actingAs($this->owner)->postJson($this->url('services'), [
            'category' => 'catering',
            'name' => 'Food service',
        ])->assertUnprocessable()
            ->assertJsonPath('error.details.category.0', 'Choose an active category assigned to this business.');

        $this->postJson($this->url('services'), [
            'category' => 'photography',
            'name' => 'Photo coverage',
            'price_to' => '5000.00',
        ])->assertUnprocessable();
    }

    public function test_package_price_rules_and_service_link_are_enforced(): void
    {
        $service = $this->supplier->services()->create([
            'supplier_category_id' => $this->category->id,
            'name' => 'Wedding photography',
            'is_active' => true,
        ]);

        $this->actingAs($this->owner)->postJson($this->url('packages'), [
            'name' => 'Wedding Basic',
            'service' => $service->ulid,
            'price_type' => 'range',
            'price_from' => '18000.00',
            'price_to' => '15000.00',
        ])->assertUnprocessable()
            ->assertJsonPath('error.details.price_to.0', 'The highest price must be greater than or equal to the starting price.');

        $created = $this->postJson($this->url('packages'), [
            'name' => 'Wedding Basic',
            'service' => $service->ulid,
            'price_type' => 'starting_at',
            'price_from' => '18000.00',
            'inclusions' => ['Ceremony coverage', 'Edited digital photos'],
            'min_guests' => 50,
            'max_guests' => 150,
        ])->assertCreated()
            ->assertJsonPath('data.service.id', $service->ulid)
            ->assertJsonPath('data.price_type', 'starting_at')
            ->assertJsonPath('data.price_from', '18000.00')
            ->assertJsonCount(2, 'data.inclusions');

        $this->assertSame('18000.00', $this->supplier->fresh()->min_package_price);
        $this->assertDatabaseHas('supplier_packages', [
            'supplier_id' => $this->supplier->id,
            'supplier_service_id' => $service->id,
        ]);
    }

    public function test_minimum_package_price_tracks_active_priced_packages_on_update_deactivate_and_delete(): void
    {
        $this->actingAs($this->owner);
        $first = $this->postJson($this->url('packages'), [
            'name' => 'Package A', 'category' => 'photography', 'price_type' => 'fixed', 'price_from' => '15000.00',
        ])->assertCreated()->json('data.id');
        $second = $this->postJson($this->url('packages'), [
            'name' => 'Package B', 'category' => 'photography', 'price_type' => 'fixed', 'price_from' => '10000.00',
        ])->assertCreated()->json('data.id');

        $this->assertSame('10000.00', $this->supplier->fresh()->min_package_price);

        $this->patchJson($this->url('packages/'.$second), ['is_active' => false])->assertOk();
        $this->assertSame('15000.00', $this->supplier->fresh()->min_package_price);

        $this->patchJson($this->url('packages/'.$first), ['price_from' => '9000.00'])->assertOk();
        $this->assertSame('9000.00', $this->supplier->fresh()->min_package_price);

        $this->deleteJson($this->url('packages/'.$first))->assertNoContent();
        $this->assertNull($this->supplier->fresh()->min_package_price);
    }

    public function test_a_package_saved_without_inclusions_keeps_the_public_page_open(): void
    {
        $package = $this->actingAs($this->owner)->postJson($this->url('packages'), ['name' => 'Package A', 'category' => 'photography', 'price_type' => 'fixed', 'price_from' => '15000.00'])->assertCreated()->json('data.id');
        $this->patchJson($this->url('packages/'.$package), ['inclusions' => null])->assertOk();
        $resource = (new PublicSupplierResource($this->supplier->fresh()->load('packages.category', 'packages.service', 'categories')))->resolve();
        $this->assertSame([], json_decode(json_encode($resource['packages']), true)[0]['inclusions']);
    }

    public function test_a_package_says_what_its_price_is_for_and_keeps_only_filled_details(): void
    {
        $data = ['name' => 'Buffet', 'category' => 'photography', 'price_type' => 'fixed', 'price_from' => '450.00'];
        $id = $this->actingAs($this->owner)->postJson($this->url('packages'), $data + [
            'price_unit' => 'per_head',
            'details' => ['exclusions' => ['Venue fee'], 'duration' => '4 hours', 'terms' => ' ', 'areas' => null],
        ])->assertCreated()->assertJsonPath('data.price_basis', 'per head')->assertJsonPath('data.details.exclusions', ['Venue fee'])
            ->assertJsonPath('data.details.terms', null)->json('data.id');
        $package = $this->supplier->packages()->where('ulid', $id)->sole();
        $this->assertEquals(['exclusions' => ['Venue fee'], 'duration' => '4 hours'], $package->details); // MySQL sorts the keys of stored JSON

        // Another edit keeps them. Own words replace the unit, and a price on request is for nothing.
        $this->patchJson($this->url('packages/'.$id), ['name' => 'Buffet A'])->assertOk()->assertJsonPath('data.details.duration', '4 hours');
        $this->patchJson($this->url('packages/'.$id), ['price_unit' => null, 'details' => ['price_basis' => 'for 3 hours']])->assertOk()
            ->assertJsonPath('data.price_basis', 'for 3 hours')->assertJsonPath('data.details.duration', null);
        $this->patchJson($this->url('packages/'.$id), ['price_type' => 'on_request', 'price_from' => null])->assertOk()->assertJsonPath('data.price_basis', null);

        $this->postJson($this->url('packages'), $data + ['price_unit' => 'per_moon'])->assertUnprocessable();
        $this->postJson($this->url('packages'), $data + ['details' => ['secret' => 'x']])->assertUnprocessable();
        $this->postJson($this->url('packages'), $data + ['details' => ['exclusions' => [['x']]]])->assertUnprocessable();
        $this->postJson($this->url('packages'), ['category' => null] + $data)->assertUnprocessable()
            ->assertJsonPath('error.details.category.0', 'Choose a category for this package.');
    }

    public function test_a_per_person_package_counts_all_guests_against_a_budget(): void
    {
        $this->supplier->packages()->create(['supplier_category_id' => $this->category->id, 'name' => 'Buffet', 'price_type' => 'fixed', 'price_from' => '450.00', 'price_unit' => 'per_head', 'is_active' => true]);
        $fits = fn (int $max, ?int $guests) => Supplier::query()->withinBudget($max, $guests)->whereKey($this->supplier->id)->exists();

        $this->assertTrue($fits(500, null));
        $this->assertFalse($fits(89999, 200));
        $this->assertTrue($fits(90000, 200));
    }

    public function test_on_request_package_has_no_numeric_price_and_is_not_in_minimum_price(): void
    {
        $this->actingAs($this->owner)->postJson($this->url('packages'), [
            'name' => 'Custom event package',
            'category' => 'photography',
            'price_type' => 'on_request',
        ])->assertCreated()
            ->assertJsonPath('data.price_from', null);

        $this->assertNull($this->supplier->fresh()->min_package_price);
    }

    public function test_a_package_keeps_its_deactivated_service_but_cannot_newly_link_one(): void
    {
        $link = ['supplier_category_id' => $this->category->id];
        $linked = $this->supplier->services()->create([...$link, 'name' => 'Linked', 'is_active' => false]);
        $other = $this->supplier->services()->create([...$link, 'name' => 'Other', 'is_active' => false]);
        $package = $this->supplier->packages()->create([
            ...$link, 'name' => 'Photo package', 'price_type' => 'on_request', 'supplier_service_id' => $linked->id, 'is_active' => true,
        ]);
        $url = $this->url('packages/'.$package->ulid);

        $this->actingAs($this->owner)->patchJson($url, ['name' => 'Renamed', 'category' => 'photography', 'service' => $linked->ulid])->assertOk();
        $this->assertSame($linked->id, $package->fresh()->supplier_service_id);
        $this->patchJson($url, ['category' => 'photography', 'service' => $other->ulid])->assertUnprocessable();
    }

    public function test_packages_and_services_are_scoped_to_the_business_and_non_members_get_404(): void
    {
        $service = $this->supplier->services()->create([
            'supplier_category_id' => $this->category->id,
            'name' => 'Photo service',
            'is_active' => true,
        ]);
        $package = $this->supplier->packages()->create([
            'name' => 'Photo package',
            'price_type' => 'on_request',
            'supplier_service_id' => $service->id,
            'supplier_category_id' => $this->category->id,
            'is_active' => true,
        ]);

        $stranger = User::factory()->create();
        $stranger->assignRole('supplier');
        $this->actingAs($stranger)->getJson($this->url('services'))->assertNotFound();
        $this->actingAs($stranger)->patchJson($this->url('services/'.$service->ulid), ['name' => 'Hijack'])->assertNotFound();
        $this->actingAs($stranger)->deleteJson($this->url('packages/'.$package->ulid))->assertNotFound();

        [, $otherSupplier] = $this->createOtherBusiness();
        $this->actingAs($this->owner)->patchJson(
            '/api/v1/supplier/businesses/'.$otherSupplier->ulid.'/services/'.$service->ulid,
            ['name' => 'Cross-business edit'],
        )->assertNotFound();
    }

    /** @return array{User, Supplier} */
    private function createOtherBusiness(): array
    {
        $other = User::factory()->create();
        $other->assignRole('supplier');
        $business = Supplier::factory()->create(['name' => 'Other Business']);
        $business->members()->attach($other->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);

        return [$other, $business];
    }

    public function test_service_price_range_uses_decimal_comparison_and_requires_a_starting_price(): void
    {
        $this->actingAs($this->owner)->postJson($this->url('services'), [
            'category' => 'photography',
            'name' => 'Photo coverage',
            'price_from' => '1.10',
            'price_to' => '1.09',
        ])->assertUnprocessable()
            ->assertJsonPath('error.details.price_to.0', 'The highest price must be greater than or equal to the starting price.');

        $this->postJson($this->url('services'), [
            'category' => 'photography',
            'name' => 'Photo coverage',
            'price_to' => '1.00',
        ])->assertUnprocessable()
            ->assertJsonPath('error.details.price_from.0', 'Enter a starting price when a highest price is provided.');
    }

    public function test_service_cannot_be_deleted_while_an_active_package_uses_it(): void
    {
        $service = $this->supplier->services()->create([
            'supplier_category_id' => $this->category->id,
            'name' => 'Wedding photography',
            'is_active' => true,
        ]);
        $this->supplier->packages()->create([
            'supplier_category_id' => $this->category->id,
            'supplier_service_id' => $service->id,
            'name' => 'Wedding package',
            'price_type' => 'on_request',
            'is_active' => true,
        ]);

        $this->actingAs($this->owner)->deleteJson($this->url('services/'.$service->ulid))
            ->assertUnprocessable()
            ->assertJsonPath('error.details.service.0', 'Unlink or remove packages using this service before deleting it.');
        $this->assertDatabaseHas('supplier_services', ['id' => $service->id, 'deleted_at' => null]);
    }

    public function test_category_cannot_be_removed_while_services_or_packages_still_use_it(): void
    {
        $otherCategory = SupplierCategory::where('slug', 'catering')->firstOrFail();
        $this->supplier->categories()->attach($otherCategory->id, ['is_primary' => false, 'sort_order' => 1]);
        $this->supplier->services()->create([
            'supplier_category_id' => $this->category->id,
            'name' => 'Wedding photography',
            'is_active' => true,
        ]);

        $this->actingAs($this->owner)->putJson($this->url('categories'), ['categories' => ['catering']])
            ->assertUnprocessable()
            ->assertJsonPath('error.details.categories.0', 'Reassign or remove services and packages using a category before removing it from this business.');
        $this->assertDatabaseHas('supplier_category_assignments', [
            'supplier_id' => $this->supplier->id,
            'supplier_category_id' => $this->category->id,
        ]);
    }

    public function test_suspended_business_cannot_change_services_or_packages(): void
    {
        $this->supplier->forceFill(['status' => SupplierStatus::Suspended])->save();
        $this->actingAs($this->owner)->postJson($this->url('services'), [
            'category' => 'photography', 'name' => 'New service',
        ])->assertStatus(409)->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');

        $this->postJson($this->url('packages'), [
            'category' => 'photography',
            'name' => 'New package', 'price_type' => 'on_request',
        ])->assertStatus(409)->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');
    }

    public function test_list_includes_inactive_items_for_the_supplier_dashboard(): void
    {
        $service = $this->supplier->services()->create([
            'supplier_category_id' => $this->category->id, 'name' => 'Inactive service', 'is_active' => false,
        ]);
        $package = $this->supplier->packages()->create([
            'name' => 'Inactive package', 'price_type' => 'on_request', 'is_active' => false,
        ]);

        $this->actingAs($this->owner)->getJson($this->url('services'))->assertOk()
            ->assertJsonPath('data.0.id', $service->ulid)->assertJsonPath('data.0.is_active', false);
        $this->getJson($this->url('packages'))->assertOk()
            ->assertJsonPath('data.0.id', $package->ulid)->assertJsonPath('data.0.is_active', false);
    }

    public function test_the_supplier_chooses_the_order_of_services_and_packages(): void
    {
        $more = ['services' => ['category' => 'photography'], 'packages' => ['category' => 'photography', 'price_type' => 'on_request']];
        foreach ($more as $kind => $fields) {
            $add = fn (string $name) => $this->actingAs($this->owner)->postJson($this->url($kind), ['name' => $name] + $fields)->assertCreated()->json('data.id');
            $names = fn (): array => $this->getJson($this->url($kind))->json('data.*.name');
            [$a, $b, $c] = array_map($add, ['Album', 'Booth', 'Coverage']);
            $this->assertSame(['Album', 'Booth', 'Coverage'], $names());

            $this->patchJson($this->url("{$kind}/reorder"), [$kind => [$c, $a, $b]])->assertNoContent();
            $this->assertSame(['Coverage', 'Album', 'Booth'], $names());
            $add('Aerial'); // after the chosen order, not first because of its name
            $this->assertSame(['Coverage', 'Album', 'Booth', 'Aerial'], $names());

            // A list from before the last change, a double and a stranger change nothing.
            $this->patchJson($this->url("{$kind}/reorder"), [$kind => [$a, $b, $c]])->assertUnprocessable();
            $this->patchJson($this->url("{$kind}/reorder"), [$kind => [$a, $a, $b, $c]])->assertUnprocessable();
            $stranger = User::factory()->create();
            $stranger->assignRole('supplier');
            $this->actingAs($stranger)->patchJson($this->url("{$kind}/reorder"), [$kind => [$a, $b, $c]])->assertNotFound();
            $this->actingAs($this->owner);
            $this->assertSame(['Coverage', 'Album', 'Booth', 'Aerial'], $names());
        }
        $this->supplier->forceFill(['status' => SupplierStatus::Suspended])->save();
        $this->patchJson($this->url('services/reorder'), ['services' => $this->supplier->services()->pluck('ulid')->all()])->assertConflict();
    }
}
