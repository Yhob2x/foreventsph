<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * How many of a day's `profile_views` were opened from a paid featured place (WP-7.2). They stay in the supplier's own
 * numbers and are left out of "Most viewed" and "Rising", because payment must not change a ranking (BR-251).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supplier_daily_stats', function (Blueprint $table) {
            $table->unsignedInteger('featured_views')->default(0)->after('profile_views');
        });
    }

    public function down(): void
    {
        Schema::table('supplier_daily_stats', function (Blueprint $table) {
            $table->dropColumn('featured_views');
        });
    }
};
