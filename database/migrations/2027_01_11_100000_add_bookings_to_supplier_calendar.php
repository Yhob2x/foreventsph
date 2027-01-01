<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** WP-9.51: a business that takes several events a day counts its bookings per date (BR-097). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('suppliers', function (Blueprint $table) {
            $table->unsignedSmallInteger('events_per_day')->nullable();
        });
        Schema::table('supplier_availability_dates', function (Blueprint $table) {
            $table->unsignedSmallInteger('bookings')->default(0);
        });
    }

    public function down(): void
    {
        Schema::table('supplier_availability_dates', function (Blueprint $table) {
            $table->dropColumn('bookings');
        });
        Schema::table('suppliers', function (Blueprint $table) {
            $table->dropColumn('events_per_day');
        });
    }
};
