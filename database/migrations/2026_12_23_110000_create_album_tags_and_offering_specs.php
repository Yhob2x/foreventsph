<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * WP-2.13 (category architecture §5.3–5.4): album tags (option-backed album-scope attributes, filterable
 * on the Work feed) and display-only `specs` JSON on services and packages.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('portfolio_album_attribute_values', function (Blueprint $table) {
            $table->id();
            $table->foreignId('portfolio_album_id')->constrained()->cascadeOnDelete();
            $table->foreignId('category_attribute_id')->constrained()->cascadeOnDelete();
            // Explicit name: the default one exceeds MySQL's 64-character limit.
            $table->foreignId('category_attribute_option_id')->constrained(indexName: 'album_attribute_values_option_foreign')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['portfolio_album_id', 'category_attribute_id', 'category_attribute_option_id'], 'album_attribute_values_unique');
            $table->index(['category_attribute_option_id', 'portfolio_album_id'], 'album_attribute_values_option_album');
        });

        Schema::table('supplier_services', function (Blueprint $table) {
            $table->json('specs')->nullable()->after('price_unit');
        });
        Schema::table('supplier_packages', function (Blueprint $table) {
            $table->json('specs')->nullable()->after('inclusions');
        });
    }

    public function down(): void
    {
        Schema::table('supplier_packages', function (Blueprint $table) {
            $table->dropColumn('specs');
        });
        Schema::table('supplier_services', function (Blueprint $table) {
            $table->dropColumn('specs');
        });
        Schema::dropIfExists('portfolio_album_attribute_values');
    }
};
