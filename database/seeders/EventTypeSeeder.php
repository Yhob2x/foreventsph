<?php

namespace Database\Seeders;

use App\Models\EventType;
use Illuminate\Database\Seeder;

/**
 * Event types (MASTER_BLUEPRINT §1.5), a separate dimension from supplier category.
 */
class EventTypeSeeder extends Seeder
{
    public const EVENT_TYPES = [
        ['wedding', 'Wedding', 10],
        ['birthday', 'Birthday', 20],
        ['debut', 'Debut', 30],
        ['christening', 'Christening', 40],
        ['anniversary', 'Anniversary', 50],
        ['graduation', 'Graduation', 55],
        ['corporate', 'Corporate', 60],
        ['other', 'Other', 70],
    ];

    public function run(): void
    {
        foreach (self::EVENT_TYPES as [$slug, $name, $order]) {
            EventType::firstOrCreate(
                ['slug' => $slug],
                ['name' => $name, 'is_active' => true, 'sort_order' => $order],
            );
        }
    }
}
