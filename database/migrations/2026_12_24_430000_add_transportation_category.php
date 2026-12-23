<?php

use App\Models\SupplierCategory;
use Database\Seeders\CategoryAttributeSeeder;
use Illuminate\Database\Migrations\Migration;

/** The Transportation category and its details (audit 2026-12-24 §5) for databases seeded before it existed. */
return new class extends Migration
{
    public function up(): void
    {
        if (SupplierCategory::query()->doesntExist()) {
            return; // A fresh database gets it from the seeders.
        }
        $category = SupplierCategory::query()->firstOrCreate(['slug' => 'transportation'], [
            'name' => 'Transportation', 'icon_key' => 'car', 'presentation' => 'catalog', 'is_active' => true,
            'sort_order' => (int) SupplierCategory::query()->max('sort_order') + 10,
        ]);
        CategoryAttributeSeeder::seedCategory($category, CategoryAttributeSeeder::ATTRIBUTES['transportation']);
    }

    /** Kept on rollback: suppliers may already list under it, and removing it would take their details with it. */
    public function down(): void {}
};
