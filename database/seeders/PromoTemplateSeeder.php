<?php

namespace Database\Seeders;

use App\Enums\PromoTemplateStatus;
use App\Models\PromoCollection;
use App\Models\PromoTemplate;
use App\Models\SupplierCategory;
use Illuminate\Database\Seeder;

/**
 * The built-in Promo Studio templates (WP-2.15), one file per group in database/seeders/promo. Adds what is missing
 * and never changes a template that exists: admins own them afterwards.
 */
class PromoTemplateSeeder extends Seeder
{
    public const COLLECTIONS = [
        'essentials' => ['Essentials', 'Everyday posts for any event business'],
        'trade-starters' => ['Made for your trade', 'Free designs for one kind of supplier'],
        'editorial' => ['Editorial', 'Magazine layouts led by your photos'],
        'signature' => ['Signature', 'Premium designs shaped around one trade'],
        'seasons' => ['Seasons', 'Holidays and peak months'],
    ];

    public const FILES = ['free', 'premium-gallery', 'premium-trade'];

    public function run(): void
    {
        $order = 0;
        foreach (self::COLLECTIONS as $slug => [$name, $description]) {
            PromoCollection::firstOrCreate(['slug' => $slug], ['name' => $name, 'description' => $description, 'sort_order' => $order += 10]);
        }
        $collections = PromoCollection::query()->pluck('id', 'slug');
        $categories = SupplierCategory::query()->pluck('id', 'slug');

        $order = 0;
        foreach (self::templates() as $key => $template) {
            $order += 10;
            if (PromoTemplate::query()->where('seed_key', $key)->exists()) {
                continue;
            }
            $row = new PromoTemplate;
            $row->forceFill([
                'seed_key' => $key,
                'promo_collection_id' => $collections[$template['collection']] ?? null,
                'ratios' => $template['ratios'] ?? ['square', 'portrait', 'landscape', 'story'],
                'formats' => ['png', 'jpg'],
                'status' => PromoTemplateStatus::Published,
                'published_at' => now(),
                'sort_order' => $order,
                ...collect($template)->only(['name', 'description', 'tier', 'purpose', 'composition', 'look', 'copy', 'available_from', 'available_until', 'repeats_yearly'])->all(),
            ])->save();
            $row->categories()->attach(array_values(array_filter(array_map(fn (string $slug) => $categories[$slug] ?? null, $template['categories'] ?? []))));
        }
    }

    /** @return array<string, array<string, mixed>> by seed key */
    public static function templates(): array
    {
        return array_merge(...array_map(fn (string $file) => require database_path("seeders/promo/{$file}.php"), self::FILES));
    }
}
