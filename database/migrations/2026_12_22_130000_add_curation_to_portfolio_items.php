<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "Best of foreventsPh" (WP-2.4): an admin's pick of a portfolio photo. Picks are never sold and never
 * change the default feed order or any ranking; paid "Featured" placement stays WP-4.4.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('portfolio_items', function (Blueprint $table) {
            $table->timestamp('curated_at')->nullable()->after('views_count')->index();
            $table->foreignId('curated_by_user_id')->nullable()->after('curated_at')->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('portfolio_items', function (Blueprint $table) {
            $table->dropConstrainedForeignId('curated_by_user_id');
            $table->dropIndex(['curated_at']);
            $table->dropColumn('curated_at');
        });
    }
};
