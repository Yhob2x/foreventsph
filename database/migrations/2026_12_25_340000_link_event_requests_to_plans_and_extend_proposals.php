<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Requests sent from an event plan, and what a proposal says about exclusions, the date and past work (WP-6.6). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('event_requests', function (Blueprint $table) {
            $table->foreignId('event_plan_id')->nullable()->after('customer_user_id')->constrained()->nullOnDelete();
        });
        Schema::table('supplier_proposals', function (Blueprint $table) {
            $table->text('exclusions')->nullable()->after('summary');
            // Null: the supplier did not say, as in every proposal from before.
            $table->string('availability', 32)->nullable()->after('exclusions');
        });
        Schema::create('proposal_portfolio_items', function (Blueprint $table) {
            $table->foreignId('supplier_proposal_id')->constrained()->cascadeOnDelete();
            $table->foreignId('portfolio_item_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('sort_order')->default(0);

            $table->primary(['supplier_proposal_id', 'portfolio_item_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('proposal_portfolio_items');
        Schema::table('supplier_proposals', fn (Blueprint $table) => $table->dropColumn(['exclusions', 'availability']));
        Schema::table('event_requests', fn (Blueprint $table) => $table->dropConstrainedForeignId('event_plan_id'));
    }
};
