<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Event organizer (WP-6.3): the program of the event day, task priority, quoted amounts and the planners' own payment notes. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('event_plan_tasks', fn (Blueprint $table) => $table->string('priority', 32)->default('normal')->after('title'));
        Schema::table('event_plan_budget_items', fn (Blueprint $table) => $table->decimal('quoted_amount', 12, 2)->nullable()->after('planned_amount'));
        MySqlSchema::addCheck('event_plan_budget_items', 'event_plan_budget_items_quoted_check', '`quoted_amount` IS NULL OR `quoted_amount` >= 0');

        Schema::create('event_plan_run_sheet_items', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('event_plan_id')->constrained()->cascadeOnDelete();
            // Clock times of the event day; a party can end after midnight.
            $table->time('starts_at');
            $table->time('ends_at')->nullable();
            $table->boolean('is_next_day')->default(false);
            $table->string('title', 150);
            $table->string('responsible', 100)->nullable();
            $table->string('location', 150)->nullable();
            $table->text('notes')->nullable();
            $table->string('status', 32)->default('pending');
            // Decides between entries that start at the same time.
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['event_plan_id', 'is_next_day', 'starts_at'], 'event_plan_run_sheet_items_order_index');
        });

        // What the planners wrote down about payments made outside foreventsPh. Not checked by anyone.
        Schema::create('event_plan_payments', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('event_plan_id')->constrained()->cascadeOnDelete();
            $table->foreignId('event_plan_budget_item_id')->nullable()->constrained()->nullOnDelete();
            $table->string('description', 150);
            $table->decimal('amount', 12, 2);
            $table->date('paid_on');
            $table->text('notes')->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['event_plan_id', 'paid_on']);
        });
        MySqlSchema::addCheck('event_plan_payments', 'event_plan_payments_amount_check', '`amount` > 0');
    }

    public function down(): void
    {
        Schema::dropIfExists('event_plan_payments');
        Schema::dropIfExists('event_plan_run_sheet_items');
        MySqlSchema::dropCheck('event_plan_budget_items', 'event_plan_budget_items_quoted_check');
        Schema::table('event_plan_budget_items', fn (Blueprint $table) => $table->dropColumn('quoted_amount'));
        Schema::table('event_plan_tasks', fn (Blueprint $table) => $table->dropColumn('priority'));
    }
};
