<?php

namespace App\Support\Database;

use Illuminate\Support\Facades\DB;

/**
 * MySQL-only DDL used by migrations (CHECK constraints, generated columns, FULLTEXT).
 *
 * Tests run on SQLite, which skips these statements; the MySQL test job covers them
 * (docs/DATABASE_DESIGN.md §2 "Driver-specific DDL").
 */
final class MySqlSchema
{
    public static function isMySql(): bool
    {
        return in_array(DB::connection()->getDriverName(), ['mysql', 'mariadb'], true);
    }

    public static function addCheck(string $table, string $name, string $expression): void
    {
        if (self::isMySql()) {
            DB::statement("ALTER TABLE `{$table}` ADD CONSTRAINT `{$name}` CHECK ({$expression})");
        }
    }

    /** DROP CONSTRAINT works on MySQL 8.0.19+ and MariaDB; DROP CHECK only on MySQL. */
    public static function dropCheck(string $table, string $name): void
    {
        if (self::isMySql()) {
            DB::statement("ALTER TABLE `{$table}` DROP CONSTRAINT `{$name}`");
        }
    }

    public static function statement(string $sql): void
    {
        if (self::isMySql()) {
            DB::statement($sql);
        }
    }
}
