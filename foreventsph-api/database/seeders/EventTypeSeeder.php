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
        ['wedding', 'Wedding'],
        ['birthday', 'Birthday'],
        ['debut', 'Debut'],
        ['christening', 'Christening'],
        ['anniversary', 'Anniversary'],
        ['corporate', 'Corporate'],
        ['other', 'Other'],
    ];

    public function run(): void
    {
        foreach (self::EVENT_TYPES as $i => [$slug, $name]) {
            EventType::firstOrCreate(
                ['slug' => $slug],
                ['name' => $name, 'is_active' => true, 'sort_order' => ($i + 1) * 10],
            );
        }
    }
}
