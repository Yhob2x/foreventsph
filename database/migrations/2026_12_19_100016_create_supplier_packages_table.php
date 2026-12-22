<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_packages', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_category_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignId('supplier_service_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name', 150);
            $table->text('description')->nullable();
            $table->string('price_type', 32)->default('starting_at');
            $table->decimal('price_from', 12, 2)->nullable();
            $table->decimal('price_to', 12, 2)->nullable();
            $table->unsignedSmallInteger('min_guests')->nullable();
            $table->unsignedSmallInteger('max_guests')->nullable();
            $table->json('inclusions')->nullable();
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['supplier_id', 'is_active']);
            $table->index(['supplier_category_id', 'price_from']);
        });

        MySqlSchema::addCheck('supplier_packages', 'supplier_packages_values_check',
            '(`price_from` IS NULL OR `price_from` >= 0) AND (`price_to` IS NULL OR `price_from` IS NULL OR `price_to` >= `price_from`) '
            .'AND (`max_guests` IS NULL OR `min_guests` IS NULL OR `max_guests` >= `min_guests`)');
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_packages');
    }
};
