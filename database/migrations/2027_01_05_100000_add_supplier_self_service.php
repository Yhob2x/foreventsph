<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** WP-9.20: dates a business cannot take (BR-097), and a profile its owner paused, apart from one an admin took offline. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_unavailable_dates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->date('date');
            $table->timestamps();
            $table->unique(['supplier_id', 'date']);
        });
        Schema::table('suppliers', function (Blueprint $table) {
            $table->timestamp('paused_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('suppliers', function (Blueprint $table) {
            $table->dropColumn('paused_at');
        });
        Schema::dropIfExists('supplier_unavailable_dates');
    }
};
