<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** WP-9.50: a date can also be available or limited (BR-097). Every date saved before keeps its meaning: unavailable. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::rename('supplier_unavailable_dates', 'supplier_availability_dates');
        Schema::table('supplier_availability_dates', function (Blueprint $table) {
            $table->renameColumn('date', 'availability_date');
        });
        Schema::table('supplier_availability_dates', function (Blueprint $table) {
            $table->string('status', 20)->default('unavailable');
            $table->string('private_notes', 255)->nullable();
            // Who is free on a date, across suppliers. One supplier's own dates use the unique key.
            $table->index(['availability_date', 'status', 'supplier_id'], 'supplier_availability_discovery_index');
        });
    }

    public function down(): void
    {
        // The table before could only say "unavailable": a free date must not come back as a taken one.
        DB::table('supplier_availability_dates')->where('status', '!=', 'unavailable')->delete();
        Schema::table('supplier_availability_dates', function (Blueprint $table) {
            $table->dropIndex('supplier_availability_discovery_index');
            $table->dropColumn(['status', 'private_notes']);
        });
        Schema::table('supplier_availability_dates', function (Blueprint $table) {
            $table->renameColumn('availability_date', 'date');
        });
        Schema::rename('supplier_availability_dates', 'supplier_unavailable_dates');
    }
};
