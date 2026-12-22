<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Per-supplier daily counters for the supplier dashboard (WP-2.8). No personal data; kept 13 months
 * (owner decision AUD-4, SupplierDailyStat is Prunable). Saves, appreciations and inquiries are read
 * live from their own tables, not copied here.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_daily_stats', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->date('stat_date');
            $table->unsignedInteger('profile_views')->default(0);
            $table->unsignedInteger('photo_views')->default(0);
            $table->unsignedInteger('contact_clicks')->default(0);
            $table->timestamps();
            $table->unique(['supplier_id', 'stat_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_daily_stats');
    }
};
