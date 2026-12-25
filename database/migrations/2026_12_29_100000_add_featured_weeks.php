<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** WP-4.9: a supplier buys a featured week. Its payment is not for a plan, so that link may be empty. Keeps all data. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('subscription_payments', function (Blueprint $table) {
            $table->unsignedBigInteger('supplier_subscription_id')->nullable()->change();
        });

        Schema::table('featured_placements', function (Blueprint $table) {
            // Set only on a bought week. The states follow from the payment and booked_at (FeaturedPlacement::weekState).
            $table->foreignId('subscription_payment_id')->nullable()->unique()->constrained()->restrictOnDelete();
            $table->timestamp('booked_at')->nullable();
            $table->timestamp('missed_notified_at')->nullable();
            $table->timestamp('reported_at')->nullable();
            $table->timestamp('refund_requested_at')->nullable();
            $table->unsignedInteger('profile_views')->default(0);
        });
    }

    public function down(): void
    {
        if (DB::table('subscription_payments')->whereNull('supplier_subscription_id')->exists()) {
            throw new RuntimeException('Payments for featured weeks exist. Going back would lose them.');
        }
        Schema::table('featured_placements', function (Blueprint $table) {
            $table->dropForeign(['subscription_payment_id']);
            $table->dropUnique(['subscription_payment_id']);
            $table->dropColumn(['subscription_payment_id', 'booked_at', 'missed_notified_at', 'reported_at', 'refund_requested_at', 'profile_views']);
        });
        Schema::table('subscription_payments', function (Blueprint $table) {
            $table->unsignedBigInteger('supplier_subscription_id')->nullable(false)->change();
        });
    }
};
