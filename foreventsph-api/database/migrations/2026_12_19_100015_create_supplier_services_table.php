<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_services', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_category_id')->constrained()->restrictOnDelete();
            $table->string('name', 150);
            $table->text('description')->nullable();
            $table->decimal('price_from', 12, 2)->nullable();
            $table->decimal('price_to', 12, 2)->nullable();
            $table->string('price_unit', 32)->nullable();
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['supplier_id', 'is_active']);
        });

        MySqlSchema::addCheck('supplier_services', 'supplier_services_prices_check',
            '(`price_from` IS NULL OR `price_from` >= 0) AND (`price_to` IS NULL OR `price_from` IS NULL OR `price_to` >= `price_from`)');
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_services');
    }
};
