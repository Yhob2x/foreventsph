<?php

namespace Database\Seeders;

use App\Enums\ContentLayout;
use App\Models\ContentTemplate;
use Illuminate\Database\Seeder;

/** The built-in Content Studio templates (WP-9.19), one per layout. Adds what is missing and changes nothing else. */
class ContentTemplateSeeder extends Seeder
{
    /** @var array<string, array{string, string, string, string}> layout: name, description, palette, typography */
    public const TEMPLATES = [
        'editorial_ranking' => ['Editorial ranking', 'A numbered list with large names and thin lines.', 'white', 'editorial'],
        'supplier_spotlight' => ['Supplier spotlight', 'One large photo with the name, services and profile address.', 'white', 'editorial'],
        'featured_portfolio' => ['Featured portfolio', 'Up to three photos of one album.', 'white', 'modern'],
        'marketplace_statistics' => ['Marketplace statistics', 'Large figures, each with its own label.', 'teal', 'editorial'],
        'category_highlight' => ['Category highlight', 'One service with photos and the towns it is offered in.', 'white', 'editorial'],
        'location_highlight' => ['Location highlight', 'One town with the services found there.', 'mist', 'editorial'],
        'event_tips' => ['Event planning tips', 'A headline with numbered tips.', 'mist', 'editorial'],
        'announcement' => ['Announcement', 'A large headline with a short text.', 'white', 'modern'],
        'promotional_banner' => ['Promotional banner', 'A short message with a button text, on teal.', 'teal', 'modern'],
        'educational_carousel' => ['Educational carousel', 'A cover, one tip per picture and a closing picture.', 'white', 'editorial'],
    ];

    public function run(): void
    {
        $order = 0;
        foreach (self::TEMPLATES as $key => [$name, $description, $palette, $typography]) {
            $order += 10;
            if (! ContentTemplate::withTrashed()->where('seed_key', $key)->exists()) {
                (new ContentTemplate)->forceFill([
                    'seed_key' => $key, 'name' => $name, 'description' => $description, 'layout' => ContentLayout::from($key),
                    'palette' => $palette, 'typography' => $typography, 'hidden_sections' => [], 'sort_order' => $order,
                ])->save();
            }
        }
    }
}
