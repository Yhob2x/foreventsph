<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** WP-9.57: what the business itself said about a date, apart from what its bookings say (BR-097). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supplier_availability_dates', function (Blueprint $table) {
            $table->string('own_status', 20)->nullable();
        });
        // A date keeps its status as the business's own, unless the bookings alone explain it. When that cannot be told
        // (counting is off), it counts as the business's own: a blocked date must never open by itself.
        DB::statement("UPDATE supplier_availability_dates SET own_status = status WHERE bookings = 0 OR EXISTS (
            SELECT 1 FROM suppliers WHERE suppliers.id = supplier_availability_dates.supplier_id AND (suppliers.events_per_day IS NULL
                OR (supplier_availability_dates.status = 'unavailable' AND supplier_availability_dates.bookings < suppliers.events_per_day)
                OR (supplier_availability_dates.status = 'limited' AND supplier_availability_dates.bookings + 1 < suppliers.events_per_day)))");
    }

    public function down(): void
    {
        Schema::table('supplier_availability_dates', function (Blueprint $table) {
            $table->dropColumn('own_status');
        });
    }
};
