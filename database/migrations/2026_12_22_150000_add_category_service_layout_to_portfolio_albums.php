<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Event albums (WP-2.10, category architecture §5.3): which of the supplier's categories and services an
 * album shows, its layout (only `gallery` until WP-2.13), and an index for the photo-level event filter.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('portfolio_albums', function (Blueprint $table) {
            $table->foreignId('supplier_category_id')->nullable()->after('location_id')->constrained()->nullOnDelete();
            $table->foreignId('supplier_service_id')->nullable()->after('supplier_category_id')->constrained()->nullOnDelete();
            $table->string('layout', 16)->default('gallery')->after('event_month');
            $table->index('event_type_id');
        });
    }

    public function down(): void
    {
        Schema::table('portfolio_albums', function (Blueprint $table) {
            $table->dropConstrainedForeignId('supplier_service_id');
            $table->dropConstrainedForeignId('supplier_category_id');
            $table->dropColumn('layout');
            $table->dropIndex(['event_type_id']);
        });
    }
};
