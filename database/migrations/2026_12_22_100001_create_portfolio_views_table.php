<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * De-duplication of photo views (WP-2.3): one row per visitor per photo per day. visitor_hash is a
 * keyed, daily-changing SHA-256; no IP address or user agent is stored. Rows are pruned after 2 days
 * (PortfolioView is Prunable); the count itself lives on portfolio_items.views_count.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('portfolio_views', function (Blueprint $table) {
            $table->id();
            $table->foreignId('portfolio_item_id')->constrained()->cascadeOnDelete();
            $table->char('visitor_hash', 64);
            $table->date('viewed_on');
            $table->timestamp('created_at')->nullable();
            $table->unique(['portfolio_item_id', 'visitor_hash']);
            $table->index('viewed_on');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('portfolio_views');
    }
};
