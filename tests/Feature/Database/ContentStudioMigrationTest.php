<?php

namespace Tests\Feature\Database;

use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/** WP-9.19: the migration on an installed site, where roles already exist. */
class ContentStudioMigrationTest extends TestCase
{
    use DatabaseMigrations;

    public function test_an_installed_site_gets_the_permission_and_templates_and_can_go_back(): void
    {
        $this->seed(RoleSeeder::class);
        $migration = require database_path('migrations/2027_01_04_100000_create_content_studio_tables.php');
        $migration->down();
        $this->assertFalse(Schema::hasTable('generated_contents'));
        $this->assertFalse(Schema::hasColumn('suppliers', 'promo_consent_at'));
        $this->assertSame(0, Permission::query()->where('name', 'content-studio.manage')->count());
        $migration->up();
        $this->assertSame(['admin', 'super_admin'], Permission::findByName('content-studio.manage', 'web')->roles->pluck('name')->sort()->values()->all());
        $this->assertGreaterThanOrEqual(10, DB::table('content_templates')->count());
    }
}
