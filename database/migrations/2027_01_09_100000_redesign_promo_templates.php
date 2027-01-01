<?php

use App\Enums\PromoComposition;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * WP-9.42: the built-in Promo Studio templates get their new designs, in three collections. A template an admin has
 * changed (see the audit log) keeps its name, texts, colours and collection, and a changed collection its name; only the drawing of its layout is new.
 * Designs suppliers saved stay: each new layout shows every text of the one it replaces.
 */
return new class extends Migration
{
    private const COLUMNS = ['name', 'description', 'composition', 'look', 'copy'];

    public function up(): void
    {
        if (! DB::table('promo_templates')->whereNotNull('seed_key')->exists()) {
            return; // fresh database: left to the seeders
        }
        $now = Carbon::now();
        $edited = fn (string $action): array => DB::table('audit_logs')->where('action', $action)->pluck('auditable_id')->all();
        $renamed = $edited('promo.collection.updated');
        $collections = [];
        foreach ([
            'essentials' => ['Essentials', 'Free designs for everyday posts, easy to fill'],
            'editorial' => ['Editorial', 'Magazine layouts led by type and photos'],
            'signature' => ['Signature', 'One strong idea per design, for posts that should stand out'],
        ] as $slug => [$name, $description]) {
            // Missing only when an admin removed it; then its templates stay where they are.
            DB::table('promo_collections')->where('slug', $slug)->whereNotIn('id', $renamed)->update(['name' => $name, 'description' => $description, 'updated_at' => $now]);
            $collections[$slug] = DB::table('promo_collections')->where('slug', $slug)->value('id');
        }
        $changed = $edited('promo.template.updated');
        $order = 0;
        foreach ($collections as $file => $collection) {
            foreach (require database_path("seeders/promo/{$file}.php") as $key => $new) {
                $order += 10;
                $row = DB::table('promo_templates')->where('seed_key', $key)->first();
                if ($row === null || in_array($row->id, $changed)) {
                    continue;
                }
                DB::table('promo_templates')->where('id', $row->id)->update([
                    ...array_map(fn ($value) => is_array($value) ? json_encode($value, JSON_UNESCAPED_UNICODE) : $value, array_intersect_key($new, array_flip(self::COLUMNS))),
                    'promo_collection_id' => $collection ?? $row->promo_collection_id,
                    'sort_order' => $order,
                    'updated_at' => $now,
                ]);
            }
        }
        // The two old collections, hidden when nothing is left in them.
        DB::table('promo_collections')->whereIn('slug', ['trade-starters', 'seasons'])
            ->whereNotExists(fn ($query) => $query->from('promo_templates')->whereColumn('promo_templates.promo_collection_id', 'promo_collections.id'))
            ->update(['is_active' => false, 'updated_at' => $now]);
    }

    /** The old drawings are gone from the code, so only layouts the old code does not know go back to one it does. */
    public function down(): void
    {
        $known = ['intro_card', 'photo_frame', 'photo_grid', 'service_spotlight', 'booking_notice', 'package_list', 'contact_card', 'new_work', 'season_greeting', 'menu_board', 'stage_poster',
            'editorial_cover', 'story_spread', 'film_strip', 'grand_venue', 'botanical_arch', 'mood_board', 'beauty_portrait', 'season_campaign', 'tasting_menu', 'run_of_show', 'neon_stage',
            'marquee_act', 'catalogue_sheet', 'gift_tag', 'dessert_table', 'luxe_package'];
        foreach (array_diff(array_column(PromoComposition::cases(), 'value'), $known) as $composition) {
            DB::table('promo_templates')->where('composition', $composition)->where('tier', 'free')->update(['composition' => 'intro_card']);
            DB::table('promo_templates')->where('composition', $composition)->where('tier', 'premium')->update(['composition' => 'luxe_package']);
        }
    }
};
