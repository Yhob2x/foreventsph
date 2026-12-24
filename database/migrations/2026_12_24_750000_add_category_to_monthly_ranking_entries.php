<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * "Best of the month" also has a list per category (O-10). A place without a category belongs to the overall list, so
 * months published before this keep their list. A category that is on a published list cannot be deleted.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('monthly_ranking_entries', function (Blueprint $table) {
            $table->foreignId('supplier_category_id')->nullable()->after('supplier_id')->constrained();
        });
        // The new index comes first: the foreign key on monthly_ranking_id always needs one.
        Schema::table('monthly_ranking_entries', function (Blueprint $table) {
            $table->unique(['monthly_ranking_id', 'supplier_category_id', 'rank'], 'monthly_ranking_entries_list_rank_unique');
        });
        Schema::table('monthly_ranking_entries', function (Blueprint $table) {
            $table->dropUnique(['monthly_ranking_id', 'rank']);
        });
    }

    public function down(): void
    {
        DB::table('monthly_ranking_entries')->whereNotNull('supplier_category_id')->delete();
        Schema::table('monthly_ranking_entries', function (Blueprint $table) {
            $table->unique(['monthly_ranking_id', 'rank']);
        });
        Schema::table('monthly_ranking_entries', function (Blueprint $table) {
            $table->dropUnique('monthly_ranking_entries_list_rank_unique');
        });
        Schema::table('monthly_ranking_entries', function (Blueprint $table) {
            $table->dropConstrainedForeignId('supplier_category_id');
        });
    }
};
