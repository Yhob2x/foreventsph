<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** WP-9.16: when the supplier was asked, after the event date, whether it was hired. Asked once. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supplier_inquiries', function (Blueprint $table) {
            $table->timestamp('outcome_reminded_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('supplier_inquiries', function (Blueprint $table) {
            $table->dropColumn('outcome_reminded_at');
        });
    }
};
