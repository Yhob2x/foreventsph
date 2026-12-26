<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** WP-9.17: what a package price is for, and optional details (exclusions, charges, duration, areas, terms). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supplier_packages', function (Blueprint $table) {
            $table->string('price_unit', 32)->nullable()->after('price_to');
            $table->json('details')->nullable()->after('inclusions');
        });
    }

    public function down(): void
    {
        Schema::table('supplier_packages', fn (Blueprint $table) => $table->dropColumn(['price_unit', 'details']));
    }
};
