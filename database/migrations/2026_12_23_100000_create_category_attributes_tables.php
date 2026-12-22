<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Category details (WP-2.12, category architecture §5.1–5.2): a profile presentation per category,
 * admin-defined attributes with options, supplier-declared values, and the guests-filter index (§6).
 * Album-scope values and service/package specs are WP-2.13.
 */
return new class extends Migration
{
    /** Seeded presentations (§5.1) for categories that exist already; every other row keeps `gallery`. */
    private const PRESENTATIONS = [
        'catering' => 'menu', 'cakes-desserts' => 'menu', 'venues' => 'venue',
        'sounds-lights' => 'catalog', 'rentals' => 'catalog', 'hosts-entertainment' => 'performer',
    ];

    public function up(): void
    {
        Schema::table('supplier_categories', function (Blueprint $table) {
            $table->string('presentation', 32)->default('gallery')->after('icon_key');
        });
        foreach (self::PRESENTATIONS as $slug => $presentation) {
            DB::table('supplier_categories')->where('slug', $slug)->where('presentation', 'gallery')->update(['presentation' => $presentation]);
        }

        Schema::create('category_attributes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_category_id')->constrained()->cascadeOnDelete();
            $table->string('key', 64);
            $table->string('label', 100);
            $table->string('scope', 16)->default('supplier');
            $table->string('value_type', 16);
            $table->string('unit', 16)->nullable();
            $table->boolean('is_filterable')->default(false);
            $table->unsignedInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->unique(['supplier_category_id', 'key']);
        });

        Schema::create('category_attribute_options', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_attribute_id')->constrained()->cascadeOnDelete();
            $table->string('key', 64);
            $table->string('label', 100);
            $table->unsignedInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->unique(['category_attribute_id', 'key']);
        });

        Schema::create('supplier_attribute_values', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->foreignId('category_attribute_id')->constrained()->cascadeOnDelete();
            $table->foreignId('category_attribute_option_id')->nullable()->constrained()->cascadeOnDelete();
            $table->integer('int_value')->nullable();
            $table->boolean('bool_value')->nullable();
            $table->timestamps();
            $table->unique(['supplier_id', 'category_attribute_id', 'category_attribute_option_id'], 'supplier_attribute_values_unique');
            $table->index(['category_attribute_option_id', 'supplier_id'], 'supplier_attribute_values_option_supplier');
            $table->index(['category_attribute_id', 'int_value'], 'supplier_attribute_values_attribute_int');
        });

        Schema::table('supplier_packages', function (Blueprint $table) {
            $table->index(['supplier_id', 'is_active', 'max_guests'], 'supplier_packages_guests');
        });
    }

    public function down(): void
    {
        Schema::table('supplier_packages', function (Blueprint $table) {
            $table->dropIndex('supplier_packages_guests');
        });
        Schema::dropIfExists('supplier_attribute_values');
        Schema::dropIfExists('category_attribute_options');
        Schema::dropIfExists('category_attributes');
        Schema::table('supplier_categories', function (Blueprint $table) {
            $table->dropColumn('presentation');
        });
    }
};
