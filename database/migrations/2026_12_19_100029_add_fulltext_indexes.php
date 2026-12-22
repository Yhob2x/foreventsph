<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // MySQL only. SQLite tests use the LIKE fallback path (docs/DATABASE_DESIGN.md §10).
        MySqlSchema::statement('ALTER TABLE `suppliers` ADD FULLTEXT `suppliers_search_ft` (`name`, `tagline`, `description`)');
        MySqlSchema::statement('ALTER TABLE `supplier_services` ADD FULLTEXT `supplier_services_search_ft` (`name`, `description`)');
    }

    public function down(): void
    {
        MySqlSchema::statement('ALTER TABLE `supplier_services` DROP INDEX `supplier_services_search_ft`');
        MySqlSchema::statement('ALTER TABLE `suppliers` DROP INDEX `suppliers_search_ft`');
    }
};
