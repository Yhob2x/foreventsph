<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

/**
 * Reference data only: no users, suppliers, reviews or other demo content (docs/DATABASE_DESIGN.md §9).
 * Every seeder is idempotent and never overwrites values an admin may have changed.
 */
class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        $this->call([
            RoleSeeder::class,
            SupplierCategorySeeder::class,
            CategoryAttributeSeeder::class,
            EventTypeSeeder::class,
            LocationSeeder::class,
            ConsentTextSeeder::class,
            PlatformSettingSeeder::class,
            SubscriptionCatalogueSeeder::class,
            PromoTemplateSeeder::class,
            ContentTemplateSeeder::class,
        ]);
    }
}
