<?php

namespace Database\Seeders;

use App\Models\CategoryAttribute;
use App\Models\SupplierCategory;
use Illuminate\Database\Seeder;

/**
 * Category detail definitions (WP-2.12, category architecture §2 and §6; owner decision CAT-4: the proposed
 * lists are admin-editable seeds). Definitions only: never values for suppliers. Rows are matched by key
 * with firstOrCreate, so admin edits (labels, order, deactivation) are never overwritten; categories that
 * do not exist are skipped. At most 3 filterable attributes per category.
 *
 * Shape: category slug => [attribute key => [label, value_type, filterable, unit, [option key => label], scope]];
 * scope defaults to `supplier`. WP-2.13 adds album tags (scope `album`) and display-only service and
 * package specs (scopes `service`, `package`; never filters).
 */
class CategoryAttributeSeeder extends Seeder
{
    public const ATTRIBUTES = [
        'photography' => [
            'specialty' => ['Specialty', 'multi', true, null, [
                'wedding-prenup' => 'Wedding and prenup', 'debut-portrait' => 'Debut and portrait',
                'kids-family' => 'Kids and family', 'corporate' => 'Corporate events',
            ]],
            'style' => ['Style', 'multi', true, null, ['candid' => 'Candid', 'traditional' => 'Traditional', 'cinematic' => 'Cinematic']],
            'drone' => ['Drone coverage', 'boolean', true, null, []],
        ],
        'videography' => [
            'specialty' => ['Specialty', 'multi', true, null, [
                'same-day-edit' => 'Same-day edit', 'highlights' => 'Highlights film',
                'documentary' => 'Documentary', 'livestream' => 'Livestream',
            ]],
            'drone' => ['Drone coverage', 'boolean', true, null, []],
        ],
        'catering' => [
            'cuisine' => ['Cuisine', 'multi', true, null, [
                'filipino' => 'Filipino', 'negrense-ilonggo' => 'Negrense and Ilonggo',
                'chinese' => 'Chinese', 'international' => 'International',
            ]],
            'service-style' => ['Service style', 'multi', true, null, [
                'buffet' => 'Buffet', 'plated' => 'Plated', 'packed-meals' => 'Packed meals',
            ]],
            'specialty' => ['Specialty', 'multi', false, null, ['lechon' => 'Lechon', 'grazing-table' => 'Grazing table']],
            'courses' => ['Number of courses', 'integer', false, null, [], 'package'],
        ],
        'venues' => [
            'setting' => ['Setting', 'multi', true, null, [
                'indoor' => 'Indoor', 'outdoor' => 'Outdoor', 'garden' => 'Garden', 'beach-resort' => 'Beach or resort',
            ]],
            'facilities' => ['Facilities', 'multi', true, null, [
                'parking' => 'Parking', 'air-conditioned' => 'Air-conditioned', 'bridal-room' => 'Bridal room',
                'kitchen' => 'Kitchen', 'rooms-for-guests' => 'Rooms for guests', 'generator' => 'Generator',
            ]],
            'specialty' => ['Venue type', 'multi', false, null, [
                'function-hall' => 'Function hall', 'restaurant' => 'Restaurant', 'resort' => 'Resort',
                'church-adjacent-hall' => 'Church-adjacent hall',
            ]],
        ],
        'event-styling-florists' => [
            'specialty' => ['Specialty', 'multi', true, null, [
                'stage-backdrop' => 'Stage and backdrop', 'floral' => 'Floral', 'balloon' => 'Balloon',
                'kiddie-theme' => 'Kiddie theme', 'ceiling-draping' => 'Ceiling and draping',
            ]],
            'theme' => ['Theme', 'multi', true, null, [
                'rustic' => 'Rustic', 'boho' => 'Boho', 'classic-elegant' => 'Classic and elegant', 'modern' => 'Modern',
                'kiddie-character' => 'Kiddie or character', 'filipiniana' => 'Filipiniana', 'garden' => 'Garden',
            ], 'album'],
        ],
        'sounds-lights' => [
            'specialty' => ['Specialty', 'multi', true, null, [
                'sound-system' => 'Sound system', 'lighting' => 'Lighting', 'led-wall' => 'LED wall',
                'stage-truss' => 'Stage and truss', 'effects' => 'Effects (smoke, sparkler)',
            ]],
            'event-scale' => ['Event scale', 'single', true, null, [
                'small' => 'Up to 100 guests', 'medium' => '100 to 300 guests', 'large' => 'Over 300 guests',
            ]],
            'coverage' => ['Good for up to', 'integer', false, 'pax', [], 'service'],
            'power-requirement' => ['Power requirement', 'text', false, null, [], 'service'],
        ],
        'hair-makeup' => [
            'specialty' => ['Specialty', 'multi', true, null, [
                'bridal' => 'Bridal', 'debut' => 'Debut', 'airbrush' => 'Airbrush',
                'hair-styling' => 'Hair styling', 'groom-entourage' => 'Groom and entourage',
            ]],
            'travels-to-venue' => ['Travels to the venue', 'boolean', false, null, []],
            'look' => ['Look', 'multi', false, null, [
                'natural' => 'Natural', 'glam' => 'Glam', 'bridal' => 'Bridal', 'debut' => 'Debut', 'airbrush' => 'Airbrush',
            ], 'album'],
        ],
        'hosts-entertainment' => [
            'specialty' => ['Act type', 'multi', true, null, [
                'host' => 'Host or emcee', 'band' => 'Band', 'dj' => 'DJ', 'dancers' => 'Dancers',
                'magician-clown' => 'Magician or clown', 'mascot' => 'Mascot',
            ]],
            'language' => ['Language', 'multi', true, null, [
                'hiligaynon' => 'Hiligaynon', 'cebuano' => 'Cebuano', 'filipino' => 'Filipino', 'english' => 'English',
            ]],
        ],
        'event-coordinators' => [
            'specialty' => ['Scope', 'multi', true, null, [
                'full-planning' => 'Full planning', 'on-the-day' => 'On-the-day coordination', 'kids-parties' => 'Kids parties',
            ]],
            'team-size' => ['Team size', 'integer', false, 'people', []],
        ],
        'cakes-desserts' => [
            'specialty' => ['Specialty', 'multi', true, null, [
                'wedding-cake' => 'Wedding cake', 'kids-cake' => 'Kids cake', 'cupcakes' => 'Cupcakes', 'dessert-table' => 'Dessert table',
            ]],
        ],
        'rentals' => [
            'specialty' => ['Item type', 'multi', true, null, [
                'tables-chairs' => 'Tables and chairs', 'tents' => 'Tents', 'tableware' => 'Tableware',
                'gowns-attire' => 'Gowns and attire', 'photo-booth' => 'Photo booth',
            ]],
            'delivery-setup' => ['Delivery and set-up', 'boolean', false, null, []],
            'quantity' => ['Quantity available', 'integer', false, 'pcs', [], 'service'],
            'size' => ['Size or dimensions', 'text', false, null, [], 'service'],
        ],
        'souvenirs' => [
            'specialty' => ['Item type', 'multi', true, null, [
                'keepsakes' => 'Keepsakes', 'edible' => 'Edible giveaways', 'printed' => 'Printed items',
                'invitations' => 'Invitations', 'loot-bags' => 'Loot bags',
            ]],
            'personalized' => ['Can be personalized', 'boolean', true, null, []],
            'minimum-order' => ['Minimum order', 'integer', false, 'pcs', [], 'service'],
            'lead-time' => ['Days needed to make', 'integer', false, 'days', [], 'service'],
        ],
        'transportation' => [
            'specialty' => ['Vehicle type', 'multi', true, null, [
                'car' => 'Car', 'van' => 'Van', 'coaster-bus' => 'Coaster or bus', 'bridal-car' => 'Bridal car',
            ]],
            'with-driver' => ['With driver', 'boolean', true, null, []],
            'fuel-included' => ['Fuel included', 'boolean', false, null, []],
            'passengers' => ['Passengers per vehicle', 'integer', false, 'pax', [], 'service'],
        ],
    ];

    public function run(): void
    {
        $categories = SupplierCategory::query()->whereIn('slug', array_keys(self::ATTRIBUTES))->get()->keyBy('slug');

        foreach (self::ATTRIBUTES as $slug => $attributes) {
            $category = $categories->get($slug);
            if ($category !== null) {
                self::seedCategory($category, $attributes);
            }
        }
    }

    /**
     * One category's definitions; also used by data migrations that add a category to existing installs.
     *
     * @param  array<string, array<int, mixed>>  $attributes
     */
    public static function seedCategory(SupplierCategory $category, array $attributes): void
    {
        $position = 0;
        foreach ($attributes as $key => $definition) {
            [$label, $type, $filterable, $unit, $options] = $definition;
            $scope = $definition[5] ?? 'supplier';
            $position += 10;
            /** @var CategoryAttribute $attribute */
            $attribute = $category->categoryAttributes()->firstOrCreate(['key' => $key], [
                'label' => $label, 'scope' => $scope, 'value_type' => $type, 'unit' => $unit,
                'is_filterable' => $filterable, 'sort_order' => $position, 'is_active' => true,
            ]);
            $optionPosition = 0;
            foreach ($options as $optionKey => $optionLabel) {
                $optionPosition += 10;
                $attribute->options()->firstOrCreate(['key' => $optionKey], [
                    'label' => $optionLabel, 'sort_order' => $optionPosition, 'is_active' => true,
                ]);
            }
        }
    }
}
