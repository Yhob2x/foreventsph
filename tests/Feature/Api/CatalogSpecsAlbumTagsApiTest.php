<?php

namespace Tests\Feature\Api;

use App\Models\CategoryAttribute;
use App\Models\PortfolioAlbum;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierService;
use App\Models\User;
use Database\Seeders\CategoryAttributeSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** WP-2.13: album tags, service/package specs, service cover and the pairs layout (category architecture §5.3–§7). */
class CatalogSpecsAlbumTagsApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private const STYLING = 'event-styling-florists';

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

    /** A public supplier in $slugs (first is primary). */
    private function supplierIn(string ...$slugs): Supplier
    {
        $supplier = $this->publicSupplier();
        $sync = [];
        foreach ($slugs as $i => $slug) {
            $sync[$this->category($slug)->id] = ['is_primary' => $i === 0, 'sort_order' => $i];
        }
        $supplier->categories()->sync($sync);

        return $supplier;
    }

    private function owner(Supplier $supplier): User
    {
        $user = $this->memberOf($supplier);
        $user->assignRole('supplier');

        return $user;
    }

    private function url(Supplier $supplier, string $suffix): string
    {
        return '/api/v1/supplier/businesses/'.$supplier->ulid.$suffix;
    }

    private function album(Supplier $supplier, array $attributes = []): PortfolioAlbum
    {
        return PortfolioAlbum::forceCreate(array_merge([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $supplier->id, 'title' => 'Set-up', 'visibility' => 'visible',
        ], $attributes));
    }

    private function tag(PortfolioAlbum $album, string $category, string $key, string $option): void
    {
        $attribute = $this->attribute($category, $key);
        $album->tagOptions()->attach($attribute->options()->where('key', $option)->value('id'), ['category_attribute_id' => $attribute->id]);
    }

    // ---------- seeding ----------

    public function test_seeder_adds_album_and_spec_definitions_idempotently(): void
    {
        $this->assertSame('album', $this->attribute(self::STYLING, 'theme')->scope->value);
        $this->assertTrue($this->attribute(self::STYLING, 'theme')->is_filterable);
        $this->assertSame('album', $this->attribute('hair-makeup', 'look')->scope->value);
        $this->assertSame(['service', 'integer', 'pcs'], [$this->attribute('rentals', 'quantity')->scope->value, $this->attribute('rentals', 'quantity')->value_type->value, $this->attribute('rentals', 'quantity')->unit]);
        $this->assertSame('text', $this->attribute('rentals', 'size')->value_type->value);
        $this->assertSame('text', $this->attribute('sounds-lights', 'power-requirement')->value_type->value);
        $this->assertSame('pax', $this->attribute('sounds-lights', 'coverage')->unit);
        $this->assertSame('package', $this->attribute('catering', 'courses')->scope->value);
        $this->assertSame(0, CategoryAttribute::whereIn('scope', ['service', 'package'])->where('is_filterable', true)->count());

        $this->attribute(self::STYLING, 'theme')->update(['label' => 'Motif']);
        $count = CategoryAttribute::count();
        $this->seed(CategoryAttributeSeeder::class);
        $this->assertSame($count, CategoryAttribute::count());
        $this->assertSame('Motif', $this->attribute(self::STYLING, 'theme')->label);
        $this->assertSame(0, DB::table('portfolio_album_attribute_values')->count());
        foreach (SupplierCategory::all() as $category) {
            $this->assertLessThanOrEqual(3, $category->categoryAttributes()->where('is_filterable', true)->count(), $category->slug);
        }
    }

    // ---------- admin ----------

    public function test_admin_scope_and_type_rules(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $this->actingAs($admin);
        $base = '/api/v1/admin/categories/rentals/attributes';

        $this->postJson($base, ['label' => 'Weight', 'value_type' => 'text', 'scope' => 'service'])->assertCreated()
            ->assertJsonPath('data.scope', 'service')->assertJsonPath('data.value_type', 'text');
        $this->postJson($base, ['label' => 'Seats', 'value_type' => 'integer', 'scope' => 'package', 'is_filterable' => false])->assertCreated();
        $this->postJson($base, ['label' => 'Colour', 'value_type' => 'multi', 'scope' => 'service', 'is_filterable' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('is_filterable', 'error.details');
        $this->postJson($base, ['label' => 'Notes', 'value_type' => 'text'])
            ->assertUnprocessable()->assertJsonValidationErrors('value_type', 'error.details');
        $this->postJson($base, ['label' => 'Indoor', 'value_type' => 'boolean', 'scope' => 'album'])
            ->assertUnprocessable()->assertJsonValidationErrors('value_type', 'error.details');
        // Rentals has 1 filter; album filters count toward the same cap of 3.
        $this->postJson($base, ['label' => 'Look', 'value_type' => 'multi', 'scope' => 'album', 'is_filterable' => true])->assertCreated();
        $this->postJson($base, ['label' => 'Venue type', 'value_type' => 'single', 'is_filterable' => true])->assertCreated();
        $this->postJson($base, ['label' => 'Era', 'value_type' => 'multi', 'scope' => 'album', 'is_filterable' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('is_filterable', 'error.details');
    }

    // ---------- album tags and layout ----------

    public function test_album_tags_are_validated_against_the_album_category(): void
    {
        $supplier = $this->supplierIn(self::STYLING, 'hair-makeup');
        $owner = $this->owner($supplier);

        // The editor endpoint carries the definitions the album and offering forms render.
        $this->actingAs($owner)->getJson($this->url($supplier, '/attributes'))->assertOk()
            ->assertJsonPath('data.0.album_attributes.0.key', 'theme')
            ->assertJsonPath('data.0.album_attributes.0.options.0.key', 'rustic')
            ->assertJsonPath('data.0.service_attributes', [])
            ->assertJsonPath('data.1.album_attributes.0.key', 'look');

        $id = $this->actingAs($owner)->postJson($this->url($supplier, '/albums'), [
            'title' => 'Garden debut', 'category' => self::STYLING, 'tags' => ['theme:rustic', 'theme:garden'], 'layout' => 'pairs',
        ])->assertCreated()->assertJsonPath('data.tags', ['theme:rustic', 'theme:garden'])->assertJsonPath('data.layout', 'pairs')->json('data.id');

        foreach ([['look:glam'], ['theme:martian'], ['specialty:floral'], ['rustic']] as $tags) {
            $this->patchJson($this->url($supplier, '/albums/'.$id), ['tags' => $tags])
                ->assertUnprocessable()->assertJsonValidationErrors('tags', 'error.details');
        }
        $this->patchJson($this->url($supplier, '/albums/'.$id), ['layout' => 'mosaic'])->assertUnprocessable();

        // A category change without tags keeps only tags that still apply; `[]` clears.
        $this->patchJson($this->url($supplier, '/albums/'.$id), ['category' => 'hair-makeup'])->assertOk()->assertJsonPath('data.tags', []);
        $this->patchJson($this->url($supplier, '/albums/'.$id), ['tags' => ['look:glam', 'look:bridal']])->assertOk()->assertJsonPath('data.tags', ['look:glam', 'look:bridal']);
        $this->patchJson($this->url($supplier, '/albums/'.$id), ['title' => 'Renamed'])->assertOk()->assertJsonPath('data.tags', ['look:glam', 'look:bridal']);
        $this->patchJson($this->url($supplier, '/albums/'.$id), ['tags' => []])->assertOk()->assertJsonPath('data.tags', []);

        // No album category: any of the business's categories.
        $this->postJson($this->url($supplier, '/albums'), ['title' => 'Mixed', 'tags' => ['theme:boho', 'look:natural']])
            ->assertCreated()->assertJsonPath('data.tags', ['theme:boho', 'look:natural']);

        // Non-members get 404 before validation.
        $stranger = $this->owner($this->supplierIn(self::STYLING));
        $this->actingAs($stranger)->patchJson($this->url($supplier, '/albums/'.$id), ['tags' => ['nope']])->assertNotFound();
    }

    // ---------- specs ----------

    public function test_service_and_package_specs_are_validated_per_scope_and_type(): void
    {
        $supplier = $this->supplierIn('rentals', 'catering');
        $this->actingAs($this->owner($supplier));
        $service = fn (array $specs) => $this->postJson($this->url($supplier, '/services'), ['category' => 'rentals', 'name' => 'Tiffany chairs', 'specs' => $specs]);

        $id = $service(['quantity' => 120, 'size' => ' 40 x 40 cm '])->assertCreated()
            ->assertJsonPath('data.specs', ['quantity' => 120, 'size' => '40 x 40 cm'])->json('data.id');
        $service([])->assertCreated()->assertJsonPath('data.specs', null);

        foreach ([
            [['quantity' => -1], 'specs.quantity'], [['quantity' => '5'], 'specs.quantity'], [['quantity' => 2.5], 'specs.quantity'],
            [['size' => str_repeat('x', 121)], 'specs.size'], [['size' => 12], 'specs.size'],
            [['wattage' => 5], 'specs'], [['delivery-setup' => true], 'specs'], [['courses' => 3], 'specs'],
        ] as [$specs, $field]) {
            $service($specs)->assertUnprocessable()->assertJsonValidationErrors($field, 'error.details');
        }
        $this->patchJson($this->url($supplier, '/services/'.$id), ['specs' => ['size' => str_repeat('x', 120)]])->assertOk()
            ->assertJsonPath('data.specs', ['size' => str_repeat('x', 120)]);
        // A category change without specs clears them: the old category's details no longer apply.
        $this->patchJson($this->url($supplier, '/services/'.$id), ['category' => 'catering'])->assertOk()->assertJsonPath('data.specs', null);

        $package = fn (array $data) => $this->postJson($this->url($supplier, '/packages'), $data + ['name' => 'Buffet A', 'price_type' => 'on_request']);
        $package(['category' => 'catering', 'specs' => ['courses' => 5]])->assertCreated()->assertJsonPath('data.specs', ['courses' => 5]);
        $package(['category' => 'catering', 'specs' => ['quantity' => 5]])->assertUnprocessable()->assertJsonValidationErrors('specs', 'error.details');
        $package(['specs' => ['courses' => 5]])->assertUnprocessable()->assertJsonValidationErrors('category', 'error.details'); // details belong to a category
        $package(['category' => 'catering', 'specs' => 'five'])->assertUnprocessable()->assertJsonValidationErrors('specs', 'error.details');
    }

    // ---------- public ----------

    public function test_public_profile_shows_labeled_specs_tags_layout_and_service_cover(): void
    {
        $supplier = $this->supplierIn('rentals', self::STYLING);
        $rentals = $this->category('rentals')->id;
        $chairs = SupplierService::forceCreate([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $supplier->id, 'supplier_category_id' => $rentals, 'name' => 'Chairs',
            'specs' => ['quantity' => 1200, 'size' => '40 x 40 cm', 'retired-key' => 'old'],
        ]);
        $tents = SupplierService::forceCreate([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $supplier->id, 'supplier_category_id' => $rentals, 'name' => 'Tents', 'sort_order' => 1,
        ]);
        $hidden = $this->album($supplier, ['title' => 'Hidden', 'supplier_service_id' => $tents->id, 'visibility' => 'hidden']);
        $this->publicPhoto($supplier, ['portfolio_album_id' => $hidden->id]);
        $album = $this->album($supplier, ['supplier_service_id' => $chairs->id, 'supplier_category_id' => $this->category(self::STYLING)->id, 'layout' => 'pairs']);
        $this->publicPhoto($supplier, ['portfolio_album_id' => $album->id]);
        $this->tag($album, self::STYLING, 'theme', 'rustic');
        $this->tag($album, self::STYLING, 'theme', 'boho');
        $this->attribute(self::STYLING, 'theme')->options()->where('key', 'boho')->update(['is_active' => false]);

        $data = $this->getJson('/api/v1/suppliers/'.$supplier->slug)->assertOk()->json('data');
        $this->assertSame([
            ['label' => 'Quantity available', 'value' => '1,200', 'unit' => 'pcs'],
            ['label' => 'Size or dimensions', 'value' => '40 x 40 cm', 'unit' => null],
        ], $data['services'][0]['specs']);
        $this->assertNotNull($data['services'][0]['cover']['url']);
        $this->assertNull($data['services'][1]['cover'], 'a hidden album never gives a cover');
        $this->assertSame(['Rustic'], $data['albums'][0]['tags']);
        $this->assertSame('pairs', $data['albums'][0]['layout']);

        // A deactivated definition is hidden publicly, without touching the stored value.
        $this->attribute('rentals', 'size')->update(['is_active' => false]);
        $specs = $this->getJson('/api/v1/suppliers/'.$supplier->slug)->json('data.services.0.specs');
        $this->assertSame([['label' => 'Quantity available', 'value' => '1,200', 'unit' => 'pcs']], $specs);
        $this->assertSame('40 x 40 cm', $chairs->fresh()->specs['size']);
    }

    public function test_album_tags_filter_photos_on_the_feed_and_suppliers_on_the_list(): void
    {
        $styling = $this->supplierIn(self::STYLING);
        $rustic = $this->album($styling);
        $this->tag($rustic, self::STYLING, 'theme', 'rustic');
        $boho = $this->album($styling);
        $this->tag($boho, self::STYLING, 'theme', 'boho');
        $hiddenRustic = $this->album($styling, ['visibility' => 'hidden']);
        $this->tag($hiddenRustic, self::STYLING, 'theme', 'rustic');
        $a = $this->publicPhoto($styling, ['portfolio_album_id' => $rustic->id]);
        $b = $this->publicPhoto($styling, ['portfolio_album_id' => $boho->id]);
        $this->publicPhoto($styling);
        $this->publicPhoto($styling, ['portfolio_album_id' => $hiddenRustic->id]);
        $other = $this->supplierIn(self::STYLING);
        $this->publicPhoto($other);

        $ids = fn (string $attr) => collect($this->getJson('/api/v1/portfolio?category='.self::STYLING.'&attr='.$attr)->assertOk()->json('data'))->pluck('id')->all();
        $this->assertSame([$a->ulid], $ids('theme:rustic'));
        $this->assertSame([$b->ulid, $a->ulid], $ids('theme:rustic,theme:boho'));
        $this->assertSame([], $ids('theme:garden'));
        $this->getJson('/api/v1/portfolio?category='.self::STYLING.'&attr=theme:martian')->assertOk()->assertJsonCount(count($this->getJson('/api/v1/portfolio?category='.self::STYLING)->json('data')), 'data'); // unknown choices are ignored

        $slugs = collect($this->getJson('/api/v1/suppliers?category='.self::STYLING.'&attr=theme:rustic')->assertOk()->json('data'))->pluck('slug')->all();
        $this->assertSame([$styling->slug], $slugs);

        // A non-filterable album detail is not a filter.
        $this->supplierIn('hair-makeup');
        $this->getJson('/api/v1/portfolio?category=hair-makeup&attr=look:glam')->assertOk();
    }
}
