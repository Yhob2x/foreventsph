<?php

namespace Tests\Feature\Database;

use App\Enums\LocationType;
use App\Models\Location;
use Database\Seeders\LocationSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Uses a fixture with FAKE codes (prefix 99/88). Real codes come only from the official PSGC datafile.
 */
class LocationImportTest extends TestCase
{
    use RefreshDatabase;

    private string $output;

    protected function setUp(): void
    {
        parent::setUp();
        $this->output = storage_path('framework/testing/psgc-negros-test.csv');
        @unlink($this->output);
        config(['locations.data_file' => $this->output]);
    }

    protected function tearDown(): void
    {
        @unlink($this->output);
        parent::tearDown();
    }

    private function import(): void
    {
        $this->artisan('locations:import-psgc', [
            'source' => base_path('tests/Fixtures/psgc-fixture-fake-codes.csv'),
            '--release' => 'test-release',
        ])->assertSuccessful();
    }

    public function test_imports_only_negros_region_provinces_cities_and_municipalities(): void
    {
        $this->import();
        $this->seed(LocationSeeder::class);

        $this->assertSame(1, Location::where('type', LocationType::Region)->count());
        $this->assertEqualsCanonicalizing(['Negros Occidental', 'Negros Oriental'], Location::where('type', LocationType::Province)->pluck('name')->all());
        $this->assertEqualsCanonicalizing(
            ['City of Kabankalan', 'Ilog', 'City of Dumaguete', 'San Jose', 'City of Bacolod'],
            Location::whereIn('type', [LocationType::City, LocationType::Municipality])->pluck('name')->all(),
        );

        // Out of scope: barangays, Siquijor and other regions.
        $this->assertFalse(Location::where('name', 'Fictional Barangay')->exists());
        $this->assertFalse(Location::where('name', 'Siquijor')->exists());
        $this->assertFalse(Location::where('name', 'Other Province')->exists());
        $this->assertSame(['test-release'], Location::distinct()->pluck('psgc_release')->all());
    }

    public function test_hierarchy_and_province_links_are_set(): void
    {
        $this->import();
        $this->seed(LocationSeeder::class);

        $occidental = Location::where('name', 'Negros Occidental')->sole();
        $kabankalan = Location::where('slug', 'kabankalan-city')->sole();
        $bacolod = Location::where('slug', 'bacolod-city')->sole();

        $this->assertSame($occidental->id, $kabankalan->parent_id);
        $this->assertSame($occidental->id, $kabankalan->province_id);
        $this->assertSame(LocationType::City, $kabankalan->type);

        // Independent city: parent is the region, province is its geographic province.
        $this->assertSame($occidental->parent_id, $bacolod->parent_id);
        $this->assertSame($occidental->id, $bacolod->province_id);
    }

    public function test_only_the_launch_towns_are_active_and_admin_choices_survive_reseed(): void
    {
        $this->import();
        $this->seed(LocationSeeder::class);

        $this->assertEqualsCanonicalizing(['kabankalan-city', 'ilog'], Location::active()->pluck('slug')->all());

        Location::where('slug', 'ilog')->update(['is_active' => false]);
        Location::where('slug', 'bacolod-city')->update(['is_active' => true]);
        $this->seed(LocationSeeder::class);

        $this->assertEqualsCanonicalizing(['kabankalan-city', 'bacolod-city'], Location::active()->pluck('slug')->all());
        $this->assertSame(8, Location::count()); // 1 region + 2 provinces + 5 cities/municipalities
    }

    public function test_the_committed_data_opens_every_launch_town(): void
    {
        config(['locations.data_file' => database_path('seeders/data/psgc-negros.csv')]);
        $this->seed(LocationSeeder::class);

        $this->assertEqualsCanonicalizing(LocationSeeder::OPEN_AT_LAUNCH, Location::active()->pluck('slug')->all());
    }

    public function test_import_requires_a_release_label(): void
    {
        $this->artisan('locations:import-psgc', ['source' => base_path('tests/Fixtures/psgc-fixture-fake-codes.csv')])
            ->assertFailed();
        $this->assertFileDoesNotExist($this->output);
    }

    public function test_import_fails_on_an_independent_city_without_a_province_mapping(): void
    {
        config(['locations.independent_cities' => []]);

        $this->artisan('locations:import-psgc', [
            'source' => base_path('tests/Fixtures/psgc-fixture-fake-codes.csv'),
            '--release' => 'test-release',
        ])->expectsOutputToContain('City of Bacolod')->assertFailed();
    }

    public function test_seeder_skips_with_a_warning_when_the_data_file_is_missing(): void
    {
        $this->seed(LocationSeeder::class);

        $this->assertSame(0, Location::count());
    }
}
