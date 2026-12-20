<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Appreciations of portfolio photos (WP-2.3): one per signed-in user per photo. The counters on
 * portfolio_items move only when a row is really inserted or deleted. Display only; never ranking.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('portfolio_appreciations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('portfolio_item_id')->constrained()->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['user_id', 'portfolio_item_id']);
            $table->index('portfolio_item_id');
        });

        Schema::table('portfolio_items', function (Blueprint $table) {
            $table->unsignedInteger('appreciations_count')->default(0)->after('sort_order');
            $table->unsignedInteger('views_count')->default(0)->after('appreciations_count');
        });
    }

    public function down(): void
    {
        Schema::table('portfolio_items', function (Blueprint $table) {
            $table->dropColumn(['appreciations_count', 'views_count']);
        });
        Schema::dropIfExists('portfolio_appreciations');
    }
};
