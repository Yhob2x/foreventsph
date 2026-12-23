<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Promo Studio (WP-2.15): template library, suppliers' saved designs and recorded template use. Additive. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('promo_collections', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->string('slug', 100)->unique();
            $table->string('name', 100);
            $table->string('description', 255)->nullable();
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('promo_templates', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            // Set for the built-in templates only, so the seeder finds them again.
            $table->string('seed_key', 64)->nullable()->unique();
            $table->foreignId('promo_collection_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name', 100);
            $table->string('description', 255);
            $table->string('tier', 16);
            $table->string('purpose', 32);
            $table->string('composition', 64);
            $table->json('look');
            $table->json('copy');
            $table->json('ratios');
            $table->json('formats');
            $table->string('status', 16)->default('draft');
            $table->timestamp('published_at')->nullable();
            // Manila calendar dates, both included; with repeats_yearly only month and day count.
            $table->date('available_from')->nullable();
            $table->date('available_until')->nullable();
            $table->boolean('repeats_yearly')->default(false);
            // Private disk paths, never public addresses.
            $table->string('preview_path')->nullable();
            $table->string('artwork_path')->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['status', 'sort_order']);
        });

        // No rows for a template: it suits every category. So a category in use cannot be deleted.
        Schema::create('promo_template_categories', function (Blueprint $table) {
            $table->foreignId('promo_template_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_category_id')->constrained()->restrictOnDelete();
            $table->primary(['promo_template_id', 'supplier_category_id'], 'promo_template_categories_primary');
        });

        Schema::create('promo_designs', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->foreignId('promo_template_id')->constrained()->restrictOnDelete();
            $table->string('name', 100);
            $table->string('ratio', 16);
            $table->json('content');
            $table->timestamps();

            $table->index(['supplier_id', 'updated_at']);
        });

        Schema::create('promo_template_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('promo_template_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->string('type', 32);
            $table->timestamp('created_at');

            $table->index(['promo_template_id', 'type', 'created_at']);
            $table->index(['supplier_id', 'type', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('promo_template_events');
        Schema::dropIfExists('promo_designs');
        Schema::dropIfExists('promo_template_categories');
        Schema::dropIfExists('promo_templates');
        Schema::dropIfExists('promo_collections');
    }
};
