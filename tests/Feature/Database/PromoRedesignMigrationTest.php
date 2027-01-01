<?php

namespace Tests\Feature\Database;

use App\Enums\PromoComposition;
use App\Models\PromoCollection;
use App\Models\PromoTemplate;
use Database\Seeders\PromoTemplateSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** WP-9.42: the migration on an installed site, where templates exist and an admin may have changed some. */
class PromoRedesignMigrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_built_in_templates_get_the_new_designs_and_admin_changes_stay(): void
    {
        $this->seed(PromoTemplateSeeder::class);
        $old = PromoCollection::create(['slug' => 'seasons', 'name' => 'Seasons', 'description' => 'Old', 'sort_order' => 50]);
        $kept = PromoCollection::create(['slug' => 'trade-starters', 'name' => 'Made for your trade', 'description' => 'Old', 'sort_order' => 40]);
        $templates = PromoTemplate::query()->whereNotNull('seed_key')->orderBy('id')->get();
        [$plain, $edited] = [$templates[0], $templates[1]];
        DB::table('promo_templates')->where('id', $plain->id)->update(['name' => 'Old name', 'promo_collection_id' => $old->id]);
        DB::table('promo_templates')->where('id', $edited->id)->update(['name' => 'Named by an admin', 'promo_collection_id' => $kept->id]);
        DB::table('audit_logs')->insert(['action' => 'promo.template.updated', 'auditable_type' => PromoTemplate::class, 'auditable_id' => $edited->id, 'created_at' => now()]);

        $signature = PromoCollection::query()->where('slug', 'signature')->sole();
        $signature->update(['name' => 'Our best']);
        DB::table('audit_logs')->insert(['action' => 'promo.collection.updated', 'auditable_type' => PromoCollection::class, 'auditable_id' => $signature->id, 'created_at' => now()]);

        $migration = require database_path('migrations/2027_01_09_100000_redesign_promo_templates.php');
        $migration->up();

        $new = PromoTemplateSeeder::templates()[$plain->seed_key];
        $this->assertSame($new['name'], $plain->fresh()->name);
        $this->assertSame($new['collection'], $plain->fresh()->collection->slug);
        $this->assertEquals($new['look'], $plain->fresh()->look);
        $this->assertSame('Named by an admin', $edited->fresh()->name);
        $this->assertSame($kept->id, $edited->fresh()->promo_collection_id);
        $this->assertSame('Our best', $signature->fresh()->name);
        $this->assertFalse((bool) $old->fresh()->is_active, 'an empty old collection is hidden');
        $this->assertTrue((bool) $kept->fresh()->is_active, 'a collection in use stays');

        $migration->down();
        $this->assertSame(0, PromoTemplate::query()->where('composition', PromoComposition::NightEdit)->count());
    }
}
