<?php

namespace Tests\Feature;

use App\Enums\PromoTemplateStatus;
use App\Models\CategoryAttribute;
use App\Models\PromoTemplate;
use App\Models\SupplierCategory;
use App\Support\ShareCards\ShareCardStyle;
use Database\Seeders\CategoryAttributeSeeder;
use Database\Seeders\PromoTemplateSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Audit 2026-12-24 R10/R15/§5: Story shape, caption details in the studio, and the Transportation category. */
class PromoStoryTransportationTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private const LOOK = ['paper' => '#FFFFFF', 'ink' => '#20231D', 'muted' => '#5B6057', 'accent' => '#0057FF', 'soft' => '#E8EEFF', 'font' => 'DMSerifDisplay-Regular'];

    public function test_a_free_supplier_exports_a_story_and_the_studio_gives_caption_details(): void
    {
        Storage::fake('local');
        Storage::fake('public');
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
        $supplier = $this->publicSupplier(attributes: ['name' => 'Sulyap Studio']);
        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $this->actingAs($owner);
        $template = new PromoTemplate;
        $template->forceFill([
            'name' => 'Free design', 'description' => 'A test design.', 'tier' => 'free', 'purpose' => 'introduction', 'composition' => 'intro_card',
            'look' => self::LOOK, 'copy' => ['headline' => 'Hello'], 'ratios' => ['square', 'portrait', 'story'], 'formats' => ['png', 'jpg'],
            'status' => PromoTemplateStatus::Published,
        ])->save();
        $url = '/api/v1/supplier/businesses/'.$supplier->ulid.'/promo';

        $this->getJson($url)->assertOk()->assertJsonPath('data.profile.name', 'Sulyap Studio')
            ->assertJsonPath('data.profile.town', $supplier->baseLocation?->name);
        $this->getJson("{$url}/templates/{$template->ulid}")->assertOk()->assertJsonPath('data.ratios.2', ['key' => 'story', 'width' => 1080, 'height' => 1920]);

        $id = $this->postJson("{$url}/designs", ['template' => $template->ulid, 'ratio' => 'story', 'content' => ['headline' => 'Garden weddings']])->assertCreated()->json('data.id');
        foreach (['png' => 'image/png', 'jpg' => 'image/jpeg'] as $format => $type) {
            $picture = $this->postJson("{$url}/designs/{$id}/export", ['format' => $format])->assertOk()->assertHeader('Content-Type', $type);
            $this->assertSame([1080, 1920], array_slice(getimagesizefromstring($picture->getContent()), 0, 2));
        }
    }

    public function test_seeded_templates_come_as_a_story_and_the_migration_adds_it_to_older_ones(): void
    {
        $this->seed([SupplierCategorySeeder::class, PromoTemplateSeeder::class]);
        $this->assertContains('story', PromoTemplate::query()->firstOrFail()->ratios);

        $older = PromoTemplate::query()->firstOrFail();
        $older->update(['ratios' => ['square', 'portrait']]);
        $squareOnly = PromoTemplate::query()->whereKeyNot($older->id)->firstOrFail();
        $squareOnly->update(['ratios' => ['square']]);
        (require database_path('migrations/2026_12_24_430001_add_story_shape_to_promo_templates.php'))->up();
        $this->assertSame(['square', 'portrait', 'story'], $older->fresh()->ratios);
        $this->assertSame(['square'], $squareOnly->fresh()->ratios);
    }

    public function test_transportation_is_seeded_with_its_details_and_designs(): void
    {
        $this->seed([SupplierCategorySeeder::class, CategoryAttributeSeeder::class]);
        $category = SupplierCategory::query()->where('slug', 'transportation')->sole();
        $this->assertSame(['Transportation', 'catalog'], [$category->name, $category->presentation->value]);
        $attributes = $category->categoryAttributes()->with('options')->get()->keyBy('key');
        $this->assertSame(['specialty', 'with-driver', 'fuel-included', 'passengers'], $attributes->keys()->all());
        $this->assertSame(['car', 'van', 'coaster-bus', 'bridal-car'], $attributes['specialty']->options->pluck('key')->all());
        $this->assertSame(['service', 'pax'], [$attributes['passengers']->scope->value, $attributes['passengers']->unit]);
        $this->assertLessThanOrEqual(3, $attributes->where('is_filterable', true)->count());
        $this->assertSame('#1F4E79', ShareCardStyle::for($category)->accent);

        $templates = collect(PromoTemplateSeeder::templates())->filter(fn ($template) => in_array('transportation', $template['categories'] ?? [], true));
        $this->assertSame(['free-ride-ready', 'premium-trade-fleet-sheet'], $templates->keys()->all());
        $this->assertSame('free', $templates['free-ride-ready']['tier']);
    }

    public function test_the_migration_adds_transportation_to_an_existing_install_once(): void
    {
        $migration = require database_path('migrations/2026_12_24_430000_add_transportation_category.php');
        $migration->up(); // fresh database: left to the seeders
        $this->assertSame(0, SupplierCategory::count());

        $this->seed([SupplierCategorySeeder::class, CategoryAttributeSeeder::class]);
        SupplierCategory::query()->where('slug', 'transportation')->delete(); // an install seeded before it existed
        $migration->up();
        $migration->up();
        $category = SupplierCategory::query()->where('slug', 'transportation')->sole();
        $this->assertSame('catalog', $category->presentation->value);
        $this->assertSame(4, CategoryAttribute::query()->where('supplier_category_id', $category->id)->count());
    }
}
