<?php

namespace Tests\Feature\Api;

use App\Models\AuditLog;
use App\Models\CategoryAttribute;
use App\Models\CategoryAttributeOption;
use App\Models\Supplier;
use App\Models\SupplierAttributeValue;
use App\Models\SupplierCategory;
use App\Models\User;
use Database\Seeders\CategoryAttributeSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** WP-2.12: category details, guests and `attr` filters, presentation (category architecture §5–§7). */
class CategoryDetailsApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SupplierCategorySeeder::class, CategoryAttributeSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
    }

    private function category(string $slug): SupplierCategory
    {
        return SupplierCategory::where('slug', $slug)->firstOrFail();
    }

    private function attribute(string $category, string $key): CategoryAttribute
    {
        return $this->category($category)->categoryAttributes()->where('key', $key)->firstOrFail();
    }

    /** A public supplier whose only (primary) category is $slug. */
    private function supplierIn(string $slug, array $attributes = []): Supplier
    {
        $supplier = $this->publicSupplier(attributes: $attributes);
        $supplier->categories()->sync([$this->category($slug)->id => ['is_primary' => true, 'sort_order' => 0]]);

        return $supplier;
    }

    /** Stores values directly (fixtures only; the API path is tested separately). */
    private function setValues(Supplier $supplier, string $category, string $key, array $options = [], ?bool $bool = null, ?int $int = null): void
    {
        $attribute = $this->attribute($category, $key);
        $rows = $options === [] ? [[null]] : array_map(fn ($o) => [$attribute->options()->where('key', $o)->value('id')], $options);
        foreach ($rows as [$optionId]) {
            SupplierAttributeValue::forceCreate([
                'supplier_id' => $supplier->id, 'category_attribute_id' => $attribute->id,
                'category_attribute_option_id' => $optionId, 'bool_value' => $bool, 'int_value' => $int,
            ]);
        }
    }

    private function package(Supplier $supplier, ?int $min, ?int $max, bool $active = true): void
    {
        $supplier->packages()->create(['name' => 'Package', 'price_type' => 'on_request', 'min_guests' => $min, 'max_guests' => $max, 'is_active' => $active]);
    }

    public function test_search_finds_suppliers_by_the_details_they_declared(): void
    {
        $dj = $this->supplierIn('hosts-entertainment', ['name' => 'Night Shift', 'tagline' => null, 'description' => 'Based in Kabankalan.']);
        $this->setValues($dj, 'hosts-entertainment', 'specialty', ['dj']);
        $host = $this->supplierIn('hosts-entertainment', ['name' => 'Kuya Ben', 'tagline' => null, 'description' => 'Based in Kabankalan.']);
        $this->setValues($host, 'hosts-entertainment', 'specialty', ['host']);
        $names = fn (string $q): array => collect($this->getJson('/api/v1/suppliers?q='.urlencode($q))->assertOk()->json('data'))->pluck('name')->sort()->values()->all();

        $this->assertSame(['Night Shift'], $names('DJ'));
        $this->assertSame(['Kuya Ben'], $names('emcees'));
        $this->assertSame(['Kuya Ben', 'Night Shift'], $names('entertainer'));
        $this->assertSame([], $names('magician'));
        $this->assertSame([], $names('for guests'));

        $this->attribute('hosts-entertainment', 'specialty')->options()->where('key', 'dj')->update(['is_active' => false]);
        $this->assertSame([], $names('DJ'));
    }

    private function admin(): User
    {
        $user = User::factory()->create();
        $user->assignRole('admin');

        return $user;
    }

    private function owner(Supplier $supplier): User
    {
        $user = $this->memberOf($supplier);
        $user->assignRole('supplier');

        return $user;
    }

    /** @return list<string> */
    private function slugs(string $url): array
    {
        return collect($this->getJson($url)->assertOk()->json('data'))->pluck('slug')->all();
    }

    // ---------- seeding ----------

    public function test_seeders_are_idempotent_keep_admin_edits_and_seed_definitions_only(): void
    {
        $this->assertSame('catalog', $this->category('rentals')->presentation->value);
        $this->assertSame('menu', $this->category('catering')->presentation->value);
        $this->assertSame('chair', $this->category('rentals')->icon_key);
        $this->assertTrue($this->attribute('rentals', 'specialty')->options()->where('key', 'gowns-attire')->exists());

        $this->attribute('catering', 'cuisine')->update(['label' => 'Food style', 'is_active' => false]);
        $attributes = CategoryAttribute::count();
        $options = CategoryAttributeOption::count();

        $this->seed([SupplierCategorySeeder::class, CategoryAttributeSeeder::class]);

        $this->assertSame($attributes, CategoryAttribute::count());
        $this->assertSame($options, CategoryAttributeOption::count());
        $this->assertSame('Food style', $this->attribute('catering', 'cuisine')->label);
        $this->assertFalse($this->attribute('catering', 'cuisine')->is_active);
        $this->assertSame(0, SupplierAttributeValue::count());
        $this->assertSame(12, SupplierCategory::count());
        foreach (SupplierCategory::all() as $category) {
            $this->assertLessThanOrEqual(3, $category->categoryAttributes()->where('is_filterable', true)->count(), $category->slug);
            $this->assertGreaterThan(0, $category->categoryAttributes()->count(), $category->slug);
        }
    }

    // ---------- admin ----------

    public function test_admin_detail_endpoints_need_the_taxonomy_permission(): void
    {
        $this->getJson('/api/v1/admin/categories/catering/attributes')->assertUnauthorized();
        $this->actingAs($this->owner($this->supplierIn('catering')))
            ->getJson('/api/v1/admin/categories/catering/attributes')->assertForbidden();
        $this->actingAs($this->owner($this->supplierIn('catering')))
            ->postJson('/api/v1/admin/categories/catering/attributes', ['label' => 'Halal', 'value_type' => 'boolean'])->assertForbidden();

        $this->actingAs($this->admin())->getJson('/api/v1/admin/categories/catering/attributes')->assertOk()
            ->assertJsonPath('data.0.key', 'cuisine')
            ->assertJsonPath('data.0.options.0.key', 'filipino')
            ->assertJsonPath('data.0.used_count', 0);
    }

    public function test_admin_creates_updates_and_deactivates_details_and_choices_with_audit(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin);

        $created = $this->postJson('/api/v1/admin/categories/catering/attributes', ['label' => 'Halal options', 'value_type' => 'boolean'])
            ->assertCreated()->assertJsonPath('data.key', 'halal-options')->assertJsonPath('data.scope', 'supplier')
            ->assertJsonPath('data.is_filterable', false)->json('data');
        $this->assertSame(1, AuditLog::where('action', 'taxonomy.attribute.created')->count());

        $this->patchJson("/api/v1/admin/categories/catering/attributes/{$created['id']}", ['label' => 'Halal', 'is_active' => false, 'key' => 'x', 'value_type' => 'multi'])
            ->assertOk()->assertJsonPath('data.label', 'Halal')->assertJsonPath('data.is_active', false)
            ->assertJsonPath('data.key', 'halal-options')->assertJsonPath('data.value_type', 'boolean');
        $this->assertSame(['label', 'is_active'], AuditLog::where('action', 'taxonomy.attribute.updated')->sole()->changes['fields']);

        // Choices: only for single/multi; keys are generated and unique per detail.
        $this->postJson("/api/v1/admin/categories/catering/attributes/{$created['id']}/options", ['label' => 'Yes'])->assertUnprocessable();
        $cuisine = $this->attribute('catering', 'cuisine');
        $option = $this->postJson("/api/v1/admin/categories/catering/attributes/{$cuisine->id}/options", ['label' => 'Spanish'])
            ->assertCreated()->assertJsonPath('data.key', 'spanish')->json('data');
        $this->postJson("/api/v1/admin/categories/catering/attributes/{$cuisine->id}/options", ['label' => 'Other', 'key' => 'filipino'])
            ->assertUnprocessable()->assertJsonValidationErrors('key', 'error.details');
        $this->patchJson("/api/v1/admin/categories/catering/attributes/{$cuisine->id}/options/{$option['id']}", ['is_active' => false])
            ->assertOk()->assertJsonPath('data.is_active', false);
        $this->assertSame(1, AuditLog::where('action', 'taxonomy.attribute_option.updated')->count());

        // Wrong parent: a detail of another category, a choice of another detail.
        $this->patchJson("/api/v1/admin/categories/venues/attributes/{$cuisine->id}", ['label' => 'X'])->assertNotFound();
        $style = $this->attribute('catering', 'service-style');
        $this->patchJson("/api/v1/admin/categories/catering/attributes/{$style->id}/options/{$option['id']}", ['label' => 'X'])->assertNotFound();

        // No hard delete route for details or choices.
        $this->deleteJson("/api/v1/admin/categories/catering/attributes/{$cuisine->id}")->assertStatus(405);
    }

    public function test_admin_filter_rules_and_presentation(): void
    {
        $this->actingAs($this->admin());

        // Catering has 2 filters; a 3rd is allowed, a 4th is not; numbers never filter.
        $this->postJson('/api/v1/admin/categories/catering/attributes', ['label' => 'Guests served', 'value_type' => 'integer', 'is_filterable' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('is_filterable', 'error.details');
        $this->postJson('/api/v1/admin/categories/catering/attributes', ['label' => 'Halal', 'value_type' => 'boolean', 'is_filterable' => true])->assertCreated();
        $this->postJson('/api/v1/admin/categories/catering/attributes', ['label' => 'Vegan', 'value_type' => 'boolean', 'is_filterable' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('is_filterable', 'error.details');
        $this->patchJson('/api/v1/admin/categories/catering/attributes/'.$this->attribute('catering', 'specialty')->id, ['is_filterable' => true])
            ->assertUnprocessable();
        // Since WP-2.13 album scope exists; it counts toward the same cap of 3.
        $this->postJson('/api/v1/admin/categories/catering/attributes', ['label' => 'Album theme', 'value_type' => 'multi', 'scope' => 'album', 'is_filterable' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('is_filterable', 'error.details');
        $this->postJson('/api/v1/admin/categories/catering/attributes', ['label' => 'Album theme', 'value_type' => 'multi', 'scope' => 'gallery'])
            ->assertUnprocessable()->assertJsonValidationErrors('scope', 'error.details');

        $this->patchJson('/api/v1/admin/categories/photography', ['presentation' => 'performer'])->assertOk()->assertJsonPath('data.presentation', 'performer');
        $this->patchJson('/api/v1/admin/categories/photography', ['presentation' => 'magazine'])->assertUnprocessable()->assertJsonValidationErrors('presentation', 'error.details');
    }

    // ---------- supplier editor ----------

    public function test_supplier_reads_and_replaces_details_for_its_own_categories(): void
    {
        $supplier = $this->supplierIn('catering');
        $owner = $this->owner($supplier);
        $url = "/api/v1/supplier/businesses/{$supplier->ulid}/attributes";

        $this->actingAs($owner)->getJson($url)->assertOk()
            ->assertJsonPath('data.0.slug', 'catering')->assertJsonPath('data.0.presentation', 'menu')
            ->assertJsonPath('data.0.attributes.0.key', 'cuisine')->assertJsonPath('data.0.attributes.0.value', []);

        $this->putJson($url, ['category' => 'catering', 'values' => ['cuisine' => ['filipino', 'chinese'], 'service-style' => ['buffet']]])
            ->assertOk()->assertJsonPath('data.0.attributes.0.value', ['filipino', 'chinese'])
            ->assertJsonPath('data.0.attributes.1.value', ['buffet']);
        $this->assertSame(3, $supplier->attributeValues()->count());
        $this->assertSame(['category_id', 'attribute_ids'], array_keys(AuditLog::where('action', 'supplier.attributes_replaced')->latest('id')->first()->changes));

        // Keys left out are cleared.
        $this->putJson($url, ['category' => 'catering', 'values' => ['cuisine' => ['chinese']]])->assertOk();
        $this->assertSame(1, $supplier->attributeValues()->count());
    }

    public function test_supplier_detail_validation(): void
    {
        $supplier = $this->supplierIn('event-coordinators');
        $owner = $this->owner($supplier);
        $url = "/api/v1/supplier/businesses/{$supplier->ulid}/attributes";
        $this->actingAs($owner);

        // A category the business does not have.
        $this->putJson($url, ['category' => 'catering', 'values' => ['cuisine' => ['filipino']]])->assertUnprocessable()->assertJsonValidationErrors('category', 'error.details');
        // Unknown key, a choice of another detail, wrong types, negative numbers.
        $this->putJson($url, ['category' => 'event-coordinators', 'values' => ['cuisine' => ['filipino']]])->assertUnprocessable()->assertJsonValidationErrors('values', 'error.details');
        $this->putJson($url, ['category' => 'event-coordinators', 'values' => ['specialty' => ['filipino']]])->assertUnprocessable()->assertJsonValidationErrors('values.specialty', 'error.details');
        $this->putJson($url, ['category' => 'event-coordinators', 'values' => ['specialty' => 'full-planning']])->assertUnprocessable()->assertJsonValidationErrors('values.specialty', 'error.details');
        $this->putJson($url, ['category' => 'event-coordinators', 'values' => ['team-size' => -1]])->assertUnprocessable()->assertJsonValidationErrors('values.team-size', 'error.details');
        $this->putJson($url, ['category' => 'event-coordinators', 'values' => ['team-size' => '5']])->assertUnprocessable()->assertJsonValidationErrors('values.team-size', 'error.details');
        $this->putJson($url, ['category' => 'event-coordinators', 'values' => ['team-size' => 6]])->assertOk()->assertJsonPath('data.0.attributes.1.value', 6);

        // Booleans; inactive choices cannot be picked.
        $hair = $this->supplierIn('hair-makeup');
        $hairUrl = "/api/v1/supplier/businesses/{$hair->ulid}/attributes";
        $this->actingAs($this->owner($hair));
        $this->putJson($hairUrl, ['category' => 'hair-makeup', 'values' => ['travels-to-venue' => 'yes']])->assertUnprocessable()->assertJsonValidationErrors('values.travels-to-venue', 'error.details');
        $this->attribute('hair-makeup', 'specialty')->options()->where('key', 'airbrush')->update(['is_active' => false]);
        $this->putJson($hairUrl, ['category' => 'hair-makeup', 'values' => ['specialty' => ['airbrush']]])->assertUnprocessable();
        $this->putJson($hairUrl, ['category' => 'hair-makeup', 'values' => ['travels-to-venue' => true, 'specialty' => ['bridal']]])->assertOk();

        // Non-members: 404, guests: 401.
        $this->actingAs($owner)->getJson($hairUrl)->assertNotFound();
        $this->putJson($hairUrl, ['category' => 'hair-makeup', 'values' => []])->assertNotFound();
        $this->assertSame(2, $hair->attributeValues()->count());
    }

    public function test_removing_a_category_deletes_its_details_in_the_same_change(): void
    {
        $supplier = $this->supplierIn('catering');
        $supplier->categories()->attach($this->category('venues')->id, ['is_primary' => false, 'sort_order' => 1]);
        $this->setValues($supplier, 'catering', 'cuisine', ['filipino']);
        $this->setValues($supplier, 'venues', 'setting', ['garden']);

        $this->actingAs($this->owner($supplier))
            ->putJson("/api/v1/supplier/businesses/{$supplier->ulid}/categories", ['categories' => ['catering']])->assertOk();

        $this->assertSame([$this->attribute('catering', 'cuisine')->id], $supplier->attributeValues()->pluck('category_attribute_id')->all());
    }

    public function test_checklist_asks_for_main_category_details_without_changing_the_score(): void
    {
        $supplier = $this->supplierIn('catering');
        $owner = $this->owner($supplier);
        $url = "/api/v1/supplier/businesses/{$supplier->ulid}";

        $before = $this->actingAs($owner)->getJson($url)->assertOk()->json('data.completeness');
        $this->assertContains(['key' => 'attributes', 'label' => 'Add details for Catering'], $before['missing']);

        $this->putJson("{$url}/attributes", ['category' => 'catering', 'values' => ['cuisine' => ['filipino']]])->assertOk();
        $after = $this->getJson($url)->json('data.completeness');
        $this->assertNotContains('attributes', array_column($after['missing'], 'key'));
        $this->assertSame($before['score'], $after['score']);

        // No item when the main category has no active details.
        CategoryAttribute::where('supplier_category_id', $this->category('catering')->id)->update(['is_active' => false]);
        SupplierAttributeValue::query()->delete();
        $this->assertNotContains('attributes', array_column($this->getJson($url)->json('data.completeness.missing'), 'key'));
    }

    // ---------- public filters ----------

    public function test_guests_filter_keeps_suppliers_without_guest_data_after_matches(): void
    {
        $noData = $this->supplierIn('catering', ['name' => 'A No Data', 'completeness_score' => 90]);
        $fits = $this->supplierIn('catering', ['name' => 'B Fits', 'completeness_score' => 10]);
        $this->package($fits, 50, 300);
        $openEnded = $this->supplierIn('catering', ['name' => 'C Open Ended', 'completeness_score' => 5]);
        $this->package($openEnded, 100, null);
        $tooSmall = $this->supplierIn('catering', ['name' => 'D Too Small', 'completeness_score' => 95]);
        $this->package($tooSmall, null, 80);
        $this->package($tooSmall, null, 500, active: false); // inactive packages do not count
        $deleted = $this->supplierIn('catering', ['name' => 'E Deleted Package']);
        $this->package($deleted, null, 900);
        $deleted->packages()->first()->delete();

        $this->assertSame([$fits->slug, $openEnded->slug, $noData->slug, $deleted->slug], $this->slugs('/api/v1/suppliers?category=catering&guests=200'));
        // Other sorts keep the same set without moving matches up.
        $this->assertEqualsCanonicalizing([$fits->slug, $openEnded->slug, $noData->slug, $deleted->slug], $this->slugs('/api/v1/suppliers?category=catering&guests=200&sort=newest'));
        $this->getJson('/api/v1/suppliers?guests=0')->assertUnprocessable()->assertJsonValidationErrors('guests', 'error.details');

        // Feed: supplier-level.
        $photo = $this->publicPhoto($tooSmall);
        $kept = $this->publicPhoto($fits);
        $ids = collect($this->getJson('/api/v1/portfolio?guests=200')->assertOk()->json('data'))->pluck('id')->all();
        $this->assertContains($kept->ulid, $ids);
        $this->assertNotContains($photo->ulid, $ids);
    }

    public function test_attr_filter_ors_within_and_ands_across_details(): void
    {
        $filipinoBuffet = $this->supplierIn('catering', ['name' => 'A']);
        $this->setValues($filipinoBuffet, 'catering', 'cuisine', ['filipino']);
        $this->setValues($filipinoBuffet, 'catering', 'service-style', ['buffet']);
        $chinesePlated = $this->supplierIn('catering', ['name' => 'B']);
        $this->setValues($chinesePlated, 'catering', 'cuisine', ['chinese']);
        $this->setValues($chinesePlated, 'catering', 'service-style', ['plated']);
        $none = $this->supplierIn('catering', ['name' => 'C']);

        $this->assertSame([$filipinoBuffet->slug], $this->slugs('/api/v1/suppliers?category=catering&attr=cuisine:filipino'));
        $this->assertEqualsCanonicalizing([$filipinoBuffet->slug, $chinesePlated->slug], $this->slugs('/api/v1/suppliers?category=catering&attr=cuisine:filipino,cuisine:chinese'));
        $this->assertSame([], $this->slugs('/api/v1/suppliers?category=catering&attr=cuisine:filipino,service-style:plated'));
        $this->assertSame([$chinesePlated->slug], $this->slugs('/api/v1/categories/catering/suppliers?attr=cuisine:chinese,service-style:plated'));
        $this->assertCount(3, $this->slugs('/api/v1/suppliers?category=catering'));

        // Booleans take key:yes.
        $drone = $this->supplierIn('photography', ['name' => 'D']);
        $this->setValues($drone, 'photography', 'drone', bool: true);
        $noDrone = $this->supplierIn('photography', ['name' => 'E']);
        $this->setValues($noDrone, 'photography', 'drone', bool: false);
        $this->assertSame([$drone->slug], $this->slugs('/api/v1/suppliers?category=photography&attr=drone:yes'));

        // Feed: supplier-level, needs `category`.
        $photo = $this->publicPhoto($filipinoBuffet);
        $other = $this->publicPhoto($none);
        $ids = collect($this->getJson('/api/v1/portfolio?category=catering&attr=cuisine:filipino')->assertOk()->json('data'))->pluck('id')->all();
        $this->assertSame([$photo->ulid], $ids);
        $this->assertNotContains($other->ulid, $ids);
    }

    public function test_attr_filter_validation_is_a_field_message(): void
    {
        $this->supplierIn('catering');
        $this->getJson('/api/v1/suppliers?attr=cuisine:filipino')->assertUnprocessable()->assertJsonValidationErrors('attr', 'error.details');
        $this->getJson('/api/v1/portfolio?attr=cuisine:filipino')->assertUnprocessable()->assertJsonValidationErrors('attr', 'error.details');
        $this->getJson('/api/v1/suppliers?category=catering&attr=wifi:yes')->assertUnprocessable()->assertJsonValidationErrors('attr', 'error.details');
        $this->getJson('/api/v1/suppliers?category=catering&attr=cuisine:martian')->assertUnprocessable()->assertJsonValidationErrors('attr', 'error.details');
        // Not filterable, or another category's detail.
        $this->getJson('/api/v1/suppliers?category=catering&attr=specialty:lechon')->assertUnprocessable()->assertJsonValidationErrors('attr', 'error.details');
        $this->getJson('/api/v1/suppliers?category=catering&attr=setting:garden')->assertUnprocessable()->assertJsonValidationErrors('attr', 'error.details');
        $this->getJson('/api/v1/suppliers?category=catering&attr=cuisine:filipino,cuisine:chinese,cuisine:international,cuisine:negrense-ilonggo,service-style:buffet,service-style:plated,service-style:packed-meals')
            ->assertUnprocessable()->assertJsonValidationErrors('attr', 'error.details');
        $this->getJson('/api/v1/suppliers?category=catering&attr=cuisine:filipino,cuisine:chinese,cuisine:international,cuisine:negrense-ilonggo,service-style:buffet,service-style:plated')->assertOk();
    }

    public function test_details_never_change_relevance_order(): void
    {
        $low = $this->supplierIn('catering', ['name' => 'Low', 'completeness_score' => 10]);
        $high = $this->supplierIn('catering', ['name' => 'High', 'completeness_score' => 90]);
        $mid = $this->supplierIn('catering', ['name' => 'Mid', 'completeness_score' => 50]);
        // The least complete supplier states the most details.
        $this->setValues($low, 'catering', 'cuisine', ['filipino', 'chinese', 'international']);
        $this->setValues($low, 'catering', 'service-style', ['buffet', 'plated']);
        $this->setValues($high, 'catering', 'cuisine', ['filipino']);
        $this->setValues($mid, 'catering', 'cuisine', ['filipino']);

        $expected = [$high->slug, $mid->slug, $low->slug];
        $this->assertSame($expected, $this->slugs('/api/v1/suppliers?category=catering'));
        $this->assertSame($expected, $this->slugs('/api/v1/suppliers?category=catering&attr=cuisine:filipino'));
        $this->assertSame($expected, $this->slugs('/api/v1/suppliers?category=catering&attr=cuisine:filipino,cuisine:chinese'));
    }

    // ---------- public resources ----------

    public function test_public_profile_and_card_show_presentation_highlights_and_details_only(): void
    {
        $supplier = $this->supplierIn('catering');
        $supplier->categories()->attach($this->category('venues')->id, ['is_primary' => false, 'sort_order' => 1]);
        $this->package($supplier, 50, 300);
        $this->setValues($supplier, 'catering', 'cuisine', ['chinese', 'filipino']);
        $this->setValues($supplier, 'catering', 'service-style', ['buffet']);
        $this->setValues($supplier, 'venues', 'setting', ['garden']);
        // An inactive choice is never shown.
        $this->setValues($supplier, 'catering', 'specialty', ['lechon']);
        $this->attribute('catering', 'specialty')->options()->where('key', 'lechon')->update(['is_active' => false]);

        $detail = $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk()->json('data');
        $this->assertSame('menu', $detail['presentation']);
        $this->assertSame(['Serves up to 300 guests', 'Filipino', 'Chinese', 'Buffet'], $detail['highlights']);
        $this->assertSame([
            ['category' => ['slug' => 'catering', 'name' => 'Catering'], 'items' => [
                ['key' => 'cuisine', 'label' => 'Cuisine', 'values' => ['Filipino', 'Chinese']],
                ['key' => 'service-style', 'label' => 'Service style', 'values' => ['Buffet']],
            ]],
            ['category' => ['slug' => 'venues', 'name' => 'Venues'], 'items' => [
                ['key' => 'setting', 'label' => 'Setting', 'values' => ['Garden']],
            ]],
        ], $detail['attributes']);

        $card = collect($this->getJson('/api/v1/suppliers?category=catering')->json('data'))->firstWhere('slug', $supplier->slug);
        $this->assertSame('Serves up to 300 guests', $card['highlights'][0]);
        $this->assertSame('menu', $card['presentation']);
        $this->assertArrayNotHasKey('guest_capacity', $card);
        $this->assertArrayNotHasKey('attribute_values', $detail);
    }

    public function test_public_category_lists_its_filters_and_guest_filter(): void
    {
        $this->supplierIn('catering');
        $this->supplierIn('photography');
        $this->attribute('catering', 'cuisine')->options()->where('key', 'chinese')->update(['is_active' => false]);

        $catering = $this->getJson('/api/v1/categories/catering')->assertOk()->json('data');
        $this->assertSame('menu', $catering['presentation']);
        $this->assertTrue($catering['guest_filter']);
        $this->assertSame(['cuisine', 'service-style'], array_column($catering['filters'], 'key'));
        $this->assertNotContains('chinese', array_column($catering['filters'][0]['options'], 'key'));
        $this->assertArrayNotHasKey('id', $catering['filters'][0]);

        $photo = $this->getJson('/api/v1/categories/photography')->json('data');
        $this->assertFalse($photo['guest_filter']);
        $this->assertSame(['specialty', 'style', 'drone'], array_column($photo['filters'], 'key'));
        $this->assertSame([], $photo['filters'][2]['options']);
        // The list stays light.
        $this->assertArrayNotHasKey('filters', $this->getJson('/api/v1/categories')->json('data.0'));
    }
}
