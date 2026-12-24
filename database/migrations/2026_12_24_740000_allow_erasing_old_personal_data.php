<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Retention (O-09, BR-291), used by `retention:purge`: an old event request loses the link to its customer,
 * and `suppliers.purged_at` records when the personal data of a deleted business was erased.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('event_requests', function (Blueprint $table) {
            $table->unsignedBigInteger('customer_user_id')->nullable()->change();
        });
        Schema::table('suppliers', function (Blueprint $table) {
            $table->timestamp('purged_at')->nullable();
        });
    }

    /** `customer_user_id` stays nullable: requests that were already made anonymous have no customer to go back to. */
    public function down(): void
    {
        Schema::table('suppliers', function (Blueprint $table) {
            $table->dropColumn('purged_at');
        });
    }
};
