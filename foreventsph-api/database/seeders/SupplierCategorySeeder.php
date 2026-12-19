<?php

namespace Database\Seeders;

use App\Models\SupplierCategory;
use Illuminate\Database\Seeder;

/**
 * Launch categories (MASTER_BLUEPRINT §1.5). Admins edit the list afterwards, so existing
 * rows are never overwritten. icon_key names a Lucide icon.
 */
class SupplierCategorySeeder extends Seeder
{
    public const CATEGORIES = [
        ['photography', 'Photography', 'camera'],
        ['videography', 'Videography', 'video'],
        ['catering', 'Catering', 'utensils'],
        ['venues', 'Venues', 'building-2'],
        ['event-styling-florists', 'Event Styling & Florists', 'flower-2'],
        ['event-coordinators', 'Event Coordinators', 'clipboard-list'],
        ['hair-makeup', 'Hair & Makeup', 'sparkles'],
        ['sounds-lights', 'Sounds & Lights', 'speaker'],
        ['hosts-entertainment', 'Hosts & Entertainment', 'mic'],
        ['cakes-desserts', 'Cakes & Desserts', 'cake'],
    ];

    public function run(): void
    {
        foreach (self::CATEGORIES as $i => [$slug, $name, $icon]) {
            SupplierCategory::firstOrCreate(
                ['slug' => $slug],
                ['name' => $name, 'icon_key' => $icon, 'is_active' => true, 'sort_order' => ($i + 1) * 10],
            );
        }
    }
}
