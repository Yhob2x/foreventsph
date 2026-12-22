<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * WP-3.3 proposals (MASTER_BLUEPRINT §9.4, DATABASE_DESIGN `supplier_proposals` / `proposal_items`).
 * Lead-based only for now: `supplier_inquiry_id` and `accepted_at` come with the work packages that write
 * them, and items have no category yet. FKs cascade like `lead_distributions` does, so the account purge
 * (force-deleting a customer's requests) still works. Totals are computed on the server (BR-183).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_proposals', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_id')->constrained('suppliers')->cascadeOnDelete();
            $table->foreignId('lead_distribution_id')->constrained('lead_distributions')->cascadeOnDelete();
            $table->foreignId('event_request_id')->constrained('event_requests')->cascadeOnDelete();
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title', 150);
            $table->text('summary')->nullable();
            $table->decimal('total_amount', 12, 2)->default(0);
            $table->date('valid_until');
            $table->text('terms_note')->nullable();
            $table->string('status', 32)->default('draft');
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('viewed_at')->nullable();
            $table->timestamp('declined_at')->nullable();
            $table->timestamp('withdrawn_at')->nullable();
            $table->timestamp('expired_at')->nullable();
            $table->string('decline_reason', 255)->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['supplier_id', 'status'], 'supplier_proposals_supplier_status_index');
            $table->index(['event_request_id', 'status'], 'supplier_proposals_request_status_index');
            $table->index(['status', 'valid_until'], 'supplier_proposals_status_valid_until_index');
        });
        MySqlSchema::addCheck('supplier_proposals', 'supplier_proposals_total_check', 'total_amount >= 0');

        Schema::create('proposal_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_proposal_id')->constrained('supplier_proposals')->cascadeOnDelete();
            $table->string('description', 500);
            $table->decimal('quantity', 10, 2)->default(1);
            $table->decimal('unit_price', 12, 2);
            $table->decimal('line_total', 12, 2);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['supplier_proposal_id', 'sort_order'], 'proposal_items_proposal_sort_index');
        });
        MySqlSchema::addCheck('proposal_items', 'proposal_items_amounts_check', 'quantity > 0 AND unit_price >= 0 AND line_total >= 0');

        Schema::table('lead_distributions', function (Blueprint $table) {
            $table->timestamp('responded_at')->nullable()->after('viewed_at');
        });
    }

    public function down(): void
    {
        Schema::table('lead_distributions', function (Blueprint $table) {
            $table->dropColumn('responded_at');
        });
        Schema::dropIfExists('proposal_items');
        Schema::dropIfExists('supplier_proposals');
    }
};
