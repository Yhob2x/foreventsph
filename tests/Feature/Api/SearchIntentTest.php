<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Models\CategoryAttribute;
use App\Models\EventType;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use Database\Seeders\CategoryAttributeSeeder;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** What a search means (App\Support\Discovery\SearchIntent): offers, events, places, names and everyday words. */
class SearchIntentTest extends TestCase
{
    use RefreshDatabase;

    /** @var array<string, Location> */
    private array $places = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([SupplierCategorySeeder::class, EventTypeSeeder::class, CategoryAttributeSeeder::class]);
        foreach (['Negros Occidental', 'City of Kabankalan', 'City of Bacolod', 'City of San Carlos', 'San Enrique'] as $i => $name) {
            $place = new Location;
            $place->forceFill(['name' => $name, 'slug' => str($name)->slug(), 'type' => $i === 0 ? LocationType::Province : LocationType::City, 'is_active' => true,
                'psgc_code' => (string) (9910000000 + $i), 'parent_id' => $this->places['Negros Occidental']->id ?? null, 'province_id' => $this->places['Negros Occidental']->id ?? null])->save();
            $this->places[$name] = $place;
        }
        $this->supplier('Lens Studio', 'photography', ['wedding'], details: ['specialty:corporate']);
        $this->supplier('Bacolod Snaps', 'photography', ['wedding', 'debut'], 'City of Bacolod', ['specialty:debut-portrait']);
        $this->supplier('Aling Nena', 'catering', ['birthday', 'debut', 'corporate'], details: ['cuisine:filipino', 'specialty:grazing-table'], attributes: ['description' => 'Serving weddings and photo shoots in Kabankalan since 2010.']);
        $this->supplier('Hacienda Hall', 'venues', ['debut', 'wedding'], details: ['specialty:function-hall']);
        $this->supplier('Bloom House', 'event-styling-florists', ['wedding']);
        $this->supplier('Glow', 'hair-makeup', ['wedding'], details: ['specialty:hair-styling']);
        $this->supplier('MC Jun', 'hosts-entertainment', ['birthday'], details: ['language:filipino']);
        $this->supplier('Chair Depot', 'rentals', ['birthday'], details: ['specialty:tables-chairs', 'specialty:photo-booth']);
        $this->supplier('Kabankalan Party Needs', 'rentals', []);
        $this->supplier('Garden Celebration', 'rentals', [], 'San Enrique');
        $this->supplier('Sweet Tooth', 'cakes-desserts', ['birthday'], 'San Enrique', ['specialty:dessert-table']);
    }

    private function supplier(string $name, string $category, array $events, string $place = 'City of Kabankalan', array $details = [], array $attributes = []): void
    {
        $supplier = Supplier::factory()->published()->create(['name' => $name, 'tagline' => null, 'description' => null, ...$attributes]);
        $categoryId = SupplierCategory::where('slug', $category)->value('id');
        $supplier->categories()->attach($categoryId, ['is_primary' => true, 'sort_order' => 0]);
        $supplier->serviceAreas()->attach($this->places[$place]->id);
        $supplier->eventTypes()->attach(EventType::whereIn('slug', $events)->pluck('id'));
        foreach ($details as $detail) {
            [$key, $option] = explode(':', $detail);
            $attribute = CategoryAttribute::where('supplier_category_id', $categoryId)->where('key', $key)->where('scope', 'supplier')->firstOrFail();
            $supplier->attributeValues()->forceCreate(['supplier_id' => $supplier->id, 'category_attribute_id' => $attribute->id,
                'category_attribute_option_id' => $attribute->options()->where('key', $option)->firstOrFail()->id]);
        }
    }

    /** @return list<string> */
    private function names(string $query): array
    {
        return collect($this->getJson("/api/v1/suppliers?per_page=48&{$query}")->assertOk()->json('data'))->pluck('name')->sort()->values()->all();
    }

    public function test_searches_find_what_was_asked_for(): void
    {
        foreach ([
            // An event that is also part of a detail label ("Debut and portrait") still means the event.
            'debut' => ['Aling Nena', 'Bacolod Snaps', 'Hacienda Hall'],
            '18th birthday' => ['Aling Nena', 'Bacolod Snaps', 'Hacienda Hall'],
            'corporate' => ['Aling Nena'],
            'kids birthday' => ['Aling Nena', 'Chair Depot', 'MC Jun', 'Sweet Tooth'],
            // The offer decides; the event only describes it.
            'debut venue' => ['Hacienda Hall'],
            'corporate caterer' => ['Aling Nena'],
            // Not the caterer whose description says "weddings", "photo" and "Kabankalan".
            'wedding photographer' => ['Bacolod Snaps', 'Lens Studio'],
            'photo' => ['Bacolod Snaps', 'Lens Studio'],
            // A place always narrows, and must be named in full.
            'photographer in Kabankalan' => ['Lens Studio'],
            'photographer bacolod' => ['Bacolod Snaps'],
            'wedding venue in Bacolod' => [],
            'San Carlos' => [],
            'San Enrique' => ['Garden Celebration', 'Sweet Tooth'],
            // A word we do not know still counts, next to a place or an event.
            'videoke in Kabankalan' => [], 'ice cream for wedding' => [], 'photo shoots in Kabankalan' => ['Lens Studio'],
            'intimate church wedding in Bacolod' => ['Bacolod Snaps'], '7th birthday ideas' => ['Aling Nena', 'Chair Depot', 'MC Jun', 'Sweet Tooth'],
            'debut for 100 pax under 5000' => ['Aling Nena', 'Bacolod Snaps', 'Hacienda Hall'],
            // Everyday spellings.
            'make up artist' => ['Glow'], 'hmua' => ['Glow'], 'hairstylist' => ['Glow'], 'hair stylist' => ['Glow'],
            'decor' => ['Bloom House'], 'pagkaon' => ['Aling Nena'], 'event place' => ['Hacienda Hall'],
            // A label found in full wins over labels that share one word.
            'photobooth' => ['Chair Depot'], 'photo booth' => ['Chair Depot'], 'tables and chairs' => ['Chair Depot'],
            'filipino food' => ['Aling Nena'],
            // A business name, even one that contains the town.
            'Kabankalan Party Needs' => ['Kabankalan Party Needs'], 'aling nena' => ['Aling Nena'],
            'garden celebration' => ['Garden Celebration'],
            '%%' => [], '100%' => [],
        ] as $search => $expected) {
            $this->assertSame($expected, $this->names('q='.rawurlencode((string) $search)), (string) $search);
        }
        $this->assertCount(8, $this->names('q=suppliers%20in%20Kabankalan'));
        $this->assertCount(11, $this->names('q=Negros'));
    }

    public function test_a_business_named_after_its_offer_does_not_hide_the_others(): void
    {
        $this->supplier('Photo Studio Uno', 'photography', []);

        $this->assertSame(['Bacolod Snaps', 'Lens Studio', 'Photo Studio Uno'], $this->names('q=photo%20studio'));
        $this->getJson('/api/v1/suppliers?q=photo%20studio')->assertJsonPath('data.0.name', 'Photo Studio Uno');
    }

    public function test_serving_the_whole_province_covers_each_town(): void
    {
        $this->supplier('Everywhere Video', 'videography', [], 'Negros Occidental');

        $this->assertSame(['Everywhere Video'], $this->names('category=videography&location=city-of-bacolod'));
        $this->assertSame(['Everywhere Video'], $this->names('q='.rawurlencode('video in Bacolod')));
        // A town's supplier does not serve its neighbour.
        $this->assertSame([], $this->names('category=venues&location=city-of-bacolod'));
    }
}
