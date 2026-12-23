<?php

namespace Database\Seeders;

use App\Models\SupplierCategory;
use Illuminate\Database\Seeder;

/**
 * Launch categories (MASTER_BLUEPRINT §1.5) plus Rentals & Equipment (WP-2.12, CAT-1: gowns and attire
 * are a Rentals specialty), Souvenirs & Giveaways (owner, 2026-12-23) and Transportation (audit 2026-12-24 §5). Admins edit the list afterwards, so existing rows are never overwritten.
 * icon_key names an icon mapped in resources/js/components/supplier/category-icon.tsx (Dafyn icons);
 * presentation is the profile emphasis (category architecture §5.1).
 */
class SupplierCategorySeeder extends Seeder
{
    public const CATEGORIES = [
        ['photography', 'Photography', 'camera', 'gallery'],
        ['videography', 'Videography', 'video', 'gallery'],
        ['catering', 'Catering', 'utensils', 'menu'],
        ['venues', 'Venues', 'building-2', 'venue'],
        ['event-styling-florists', 'Event Styling & Florists', 'flower-2', 'gallery'],
        ['event-coordinators', 'Event Coordinators', 'clipboard-list', 'gallery'],
        ['hair-makeup', 'Hair & Makeup', 'sparkles', 'gallery'],
        ['sounds-lights', 'Sounds & Lights', 'speaker', 'catalog'],
        ['hosts-entertainment', 'Hosts & Entertainment', 'mic', 'performer'],
        ['cakes-desserts', 'Cakes & Desserts', 'cake', 'menu'],
        ['rentals', 'Rentals & Equipment', 'chair', 'catalog'],
        ['souvenirs', 'Souvenirs & Giveaways', 'gift', 'catalog'],
        ['transportation', 'Transportation', 'car', 'catalog'],
    ];

    public function run(): void
    {
        foreach (self::CATEGORIES as $i => [$slug, $name, $icon, $presentation]) {
            SupplierCategory::firstOrCreate(
                ['slug' => $slug],
                ['name' => $name, 'icon_key' => $icon, 'presentation' => $presentation, 'is_active' => true, 'sort_order' => ($i + 1) * 10],
            );
        }
    }
}
