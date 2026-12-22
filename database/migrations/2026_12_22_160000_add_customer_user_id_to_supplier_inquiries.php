<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Customer inquiry history (WP-2.6): the signed-in customer who sent an inquiry. Guests leave it null.
 * Account purge clears it; the supplier keeps the inquiry (Q-05, owner decision 2026-12-22, OD-11 review pending).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supplier_inquiries', function (Blueprint $table) {
            $table->foreignId('customer_user_id')->nullable()->after('supplier_package_id')->constrained('users')->nullOnDelete();
            $table->index(['customer_user_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::table('supplier_inquiries', function (Blueprint $table) {
            $table->dropForeign(['customer_user_id']);
            $table->dropIndex(['customer_user_id', 'created_at']);
            $table->dropColumn('customer_user_id');
        });
    }
};
