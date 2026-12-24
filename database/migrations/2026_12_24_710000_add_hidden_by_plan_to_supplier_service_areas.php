<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Service areas over the plan's limit stay saved but stop counting (BR-062, integrity audit O-04). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supplier_service_areas', function (Blueprint $table) {
            $table->boolean('hidden_by_plan')->default(false)->after('location_id');
        });
    }

    public function down(): void
    {
        Schema::table('supplier_service_areas', function (Blueprint $table) {
            $table->dropColumn('hidden_by_plan');
        });
    }
};
