<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** WP-4.2: subscriptions with manual payment confirmation (DATABASE_DESIGN §6.9; no proof upload, P4-9). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_subscriptions', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_id')->constrained()->restrictOnDelete();
            $table->foreignId('subscription_plan_id')->constrained()->restrictOnDelete();
            $table->string('status', 32)->default('pending_payment');
            $table->string('billing_interval', 32)->default('monthly');
            $table->decimal('price_amount', 12, 2);
            $table->timestamp('started_at')->nullable();
            $table->timestamp('current_period_start')->nullable();
            $table->timestamp('current_period_end')->nullable();
            $table->timestamp('grace_ends_at')->nullable();
            $table->boolean('cancel_at_period_end')->default(false);
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamp('expired_at')->nullable();
            $table->foreignId('granted_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['supplier_id', 'status'], 'supplier_subscriptions_supplier_status_index');
            $table->index(['status', 'current_period_end'], 'supplier_subscriptions_status_period_end_index');
            $table->index(['status', 'grace_ends_at'], 'supplier_subscriptions_status_grace_index');
        });
        // One current (active or past_due) subscription per supplier; the app also checks it under the supplier lock.
        MySqlSchema::statement('ALTER TABLE `supplier_subscriptions` ADD COLUMN `current_lock` BIGINT UNSIGNED '
            ."GENERATED ALWAYS AS (CASE WHEN `status` IN ('active','past_due') THEN `supplier_id` END) STORED, "
            .'ADD UNIQUE KEY `supplier_subscriptions_current_lock_unique` (`current_lock`)');
        MySqlSchema::addCheck('supplier_subscriptions', 'supplier_subscriptions_price_check', '`price_amount` >= 0');

        Schema::create('subscription_payments', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_subscription_id')->constrained()->restrictOnDelete();
            $table->foreignId('supplier_id')->constrained()->restrictOnDelete();
            $table->string('purpose', 32)->default('subscription');
            $table->decimal('amount', 12, 2);
            $table->string('status', 32)->default('pending');
            $table->string('method', 32);
            $table->string('payer_reference', 100)->nullable();
            $table->date('period_start')->nullable();
            $table->date('period_end')->nullable();
            $table->foreignId('submitted_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('confirmed_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('confirmed_at')->nullable();
            $table->string('status_reason', 255)->nullable();
            $table->decimal('refunded_amount', 12, 2)->default(0);
            $table->string('refund_reason', 255)->nullable();
            $table->string('idempotency_key', 64)->unique();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['supplier_id', 'created_at'], 'subscription_payments_supplier_created_index');
            $table->index(['status', 'created_at'], 'subscription_payments_status_created_index');
            $table->index(['method', 'payer_reference'], 'subscription_payments_method_reference_index');
        });
        MySqlSchema::addCheck('subscription_payments', 'subscription_payments_amount_check', '`amount` > 0 AND `refunded_amount` BETWEEN 0 AND `amount`');

        Schema::create('payment_transactions', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('subscription_payment_id')->constrained()->restrictOnDelete();
            $table->string('transaction_type', 32);
            $table->string('provider', 32)->default('manual');
            $table->string('provider_reference', 191)->nullable();
            $table->decimal('amount', 12, 2);
            $table->string('status', 32)->default('succeeded');
            $table->timestamp('occurred_at');
            $table->string('reason', 255)->nullable();
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('idempotency_key', 64)->unique();
            $table->timestamps();

            $table->index(['subscription_payment_id', 'occurred_at'], 'payment_transactions_payment_occurred_index');
        });
        MySqlSchema::addCheck('payment_transactions', 'payment_transactions_amount_check', '`amount` > 0');
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_transactions');
        Schema::dropIfExists('subscription_payments');
        Schema::dropIfExists('supplier_subscriptions');
    }
};
