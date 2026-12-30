<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * WP-4.10 (owner decision 2026-12-30): a payment has a receipt picture, and Pro costs ₱299 a month or ₱2,990 a year.
 * Only untouched seed prices change; a price an admin set is kept.
 */
return new class extends Migration
{
    private const PRICES = [
        // column => [old, new]
        'price_monthly' => [399, 299],
        'price_annual' => [3990, 2990],
    ];

    public function up(): void
    {
        Schema::table('subscription_payments', function (Blueprint $table) {
            $table->string('receipt_path', 255)->nullable()->after('payer_reference');
        });
        $this->reprice(0, 1);
    }

    public function down(): void
    {
        if (DB::table('subscription_payments')->whereNotNull('receipt_path')->exists()) {
            throw new RuntimeException('Payments with receipts exist. Going back would lose them.');
        }
        Schema::table('subscription_payments', fn (Blueprint $table) => $table->dropColumn('receipt_path'));
        $this->reprice(1, 0);
    }

    private function reprice(int $from, int $to): void
    {
        foreach (self::PRICES as $column => $values) {
            DB::table('subscription_plans')->where('code', 'pro')->where($column, $values[$from])->update([$column => $values[$to], 'updated_at' => now()]);
        }
    }
};
