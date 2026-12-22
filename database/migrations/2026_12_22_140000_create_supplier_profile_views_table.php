<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * De-duplication of supplier profile views and Messenger opens (WP-2.8): one row per visitor, per
 * supplier, per kind (`view` or `contact`), per day. visitor_hash is the same keyed, daily-changing
 * SHA-256 as portfolio_views; no IP address or user agent is stored. Rows are pruned after 2 days
 * (SupplierProfileView is Prunable); the counts live in supplier_daily_stats.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_profile_views', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 16);
            $table->char('visitor_hash', 64);
            $table->date('viewed_on');
            $table->timestamp('created_at')->nullable();
            $table->unique(['supplier_id', 'kind', 'visitor_hash']);
            $table->index('viewed_on');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_profile_views');
    }
};
