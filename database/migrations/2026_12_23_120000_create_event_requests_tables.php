<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Event requests (WP-2.5, MASTER_BLUEPRINT §8.1, BR-131/BR-132). Phase 2 only captures them:
 * no supplier sees a request until Phase 3 matching (PRD Q-03, owner decision 2026-12-23).
 * Per-service budgets, venue notes and matching tables are left for the work package that uses them.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('event_requests', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('customer_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('event_type_id')->constrained('event_types');
            $table->foreignId('location_id')->constrained('locations');
            $table->date('event_date');
            $table->unsignedSmallInteger('guest_count');
            $table->decimal('budget_total', 12, 2)->nullable();
            $table->text('notes')->nullable();
            $table->string('status', 20)->default('submitted');
            $table->foreignId('consent_text_id')->constrained('consent_texts');
            $table->timestamp('consent_given_at');
            // Admin follow-up note (admins only, never shown to the customer or a supplier).
            $table->text('admin_note')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['customer_user_id', 'created_at']);
            $table->index(['status', 'event_date']);
        });

        Schema::create('event_request_services', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_request_id')->constrained('event_requests')->cascadeOnDelete();
            $table->foreignId('supplier_category_id')->constrained('supplier_categories');
            $table->timestamps();

            $table->unique(['event_request_id', 'supplier_category_id'], 'event_request_services_request_category_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_request_services');
        Schema::dropIfExists('event_requests');
    }
};
