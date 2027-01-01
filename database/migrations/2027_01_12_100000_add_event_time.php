<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** WP-9.53: when an event starts, next to its date. Optional everywhere. */
return new class extends Migration
{
    private const TABLES = ['supplier_inquiries', 'event_requests', 'event_plans', 'supplier_quotations'];

    public function up(): void
    {
        foreach (self::TABLES as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->time('event_time')->nullable()->after('event_date'));
        }
    }

    public function down(): void
    {
        foreach (self::TABLES as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn('event_time'));
        }
    }
};
