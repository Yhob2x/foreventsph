<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_category_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_category_id')->constrained()->restrictOnDelete();
            $table->boolean('is_primary')->default(false);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->unique(['supplier_id', 'supplier_category_id'], 'supplier_category_assignments_unique');
            $table->index(['supplier_category_id', 'supplier_id'], 'supplier_category_assignments_category_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_category_assignments');
    }
};
