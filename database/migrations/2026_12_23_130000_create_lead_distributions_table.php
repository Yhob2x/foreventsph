<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Matched leads (WP-3.1, MASTER_BLUEPRINT §8.4, BR-156/BR-157). One row per supplier that actually
 * receives an event request; the unique key keeps matching idempotent per (request, supplier).
 * `event_requests.matched_at` records the last matching run, so "no match" is distinguishable
 * from "not matched yet" (BR-158). `lead_matches` (every candidate considered) is not built yet.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('lead_distributions', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('event_request_id')->constrained('event_requests')->cascadeOnDelete();
            $table->foreignId('supplier_id')->constrained('suppliers')->cascadeOnDelete();
            // The requested category this supplier was matched for.
            $table->foreignId('supplier_category_id')->constrained('supplier_categories');
            $table->string('status', 20)->default('sent');
            // Position within its category when distributed (1 = best ranked).
            $table->unsignedTinyInteger('category_rank'); // not `rank`: reserved in MySQL 8
            $table->timestamp('distributed_at');
            $table->timestamps();

            $table->unique(['event_request_id', 'supplier_id'], 'lead_distributions_request_supplier_unique');
            $table->index(['supplier_id', 'distributed_at'], 'lead_distributions_supplier_distributed_index');
            $table->index(['event_request_id', 'supplier_category_id'], 'lead_distributions_request_category_index');
        });

        Schema::table('event_requests', function (Blueprint $table) {
            $table->timestamp('matched_at')->nullable()->after('status');
        });
    }

    public function down(): void
    {
        Schema::table('event_requests', function (Blueprint $table) {
            $table->dropColumn('matched_at');
        });
        Schema::dropIfExists('lead_distributions');
    }
};
