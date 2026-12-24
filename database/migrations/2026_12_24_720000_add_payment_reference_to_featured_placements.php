<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** O-06 (BR-256): the payment a featured place was given for. Empty means the admin gave it without a payment. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('featured_placements', function (Blueprint $table) {
            $table->string('payment_reference', 100)->nullable()->after('label');
        });
    }

    public function down(): void
    {
        Schema::table('featured_placements', function (Blueprint $table) {
            $table->dropColumn('payment_reference');
        });
    }
};
