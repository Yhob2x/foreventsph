<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Visits that arrived through a shared link (`?ref=share-…`, owner request 2026-12-24): per supplier per Manila day,
 * de-duplicated like profile views. Private to the supplier and admins; never public, never ranking.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supplier_daily_stats', function (Blueprint $table) {
            $table->unsignedInteger('share_visits')->default(0)->after('contact_clicks');
        });
    }

    public function down(): void
    {
        Schema::table('supplier_daily_stats', function (Blueprint $table) {
            $table->dropColumn('share_visits');
        });
    }
};
