<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * WP-3.2. `lead_matches` (BR-156, REQ-M21-03): one row per candidate considered per requested category,
 * with the rank inputs and why it was or was not selected; written by LeadMatchingService and pruned with
 * the request (cascade). Admin-only. Lead inbox columns on `lead_distributions` (DATABASE_DESIGN §lead_distributions):
 * status names follow the design (`sent` becomes `delivered`), plus viewed/declined times and the decline reason.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('lead_matches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_request_id')->constrained('event_requests')->cascadeOnDelete();
            $table->foreignId('supplier_category_id')->constrained('supplier_categories')->cascadeOnDelete();
            $table->foreignId('supplier_id')->constrained('suppliers')->cascadeOnDelete();
            $table->foreignId('lead_distribution_id')->nullable()->constrained('lead_distributions')->nullOnDelete();
            $table->boolean('is_selected')->default(false);
            $table->unsignedSmallInteger('rank_position')->nullable(); // among eligible candidates; not `rank` (reserved)
            $table->string('exclusion_reason', 32)->nullable();
            $table->json('criteria')->nullable(); // rank inputs snapshot, never queried
            $table->timestamp('matched_at');
            $table->timestamps();

            $table->unique(['event_request_id', 'supplier_category_id', 'supplier_id'], 'lead_matches_request_category_supplier_unique');
            $table->index(['supplier_id', 'matched_at'], 'lead_matches_supplier_matched_index');
        });

        Schema::table('lead_distributions', function (Blueprint $table) {
            $table->timestamp('viewed_at')->nullable()->after('distributed_at');
            $table->timestamp('declined_at')->nullable()->after('viewed_at');
            $table->string('decline_reason', 32)->nullable()->after('declined_at');
            $table->index(['supplier_id', 'status'], 'lead_distributions_supplier_status_index');
        });
        Schema::table('lead_distributions', function (Blueprint $table) {
            $table->string('status', 20)->default('delivered')->change();
        });
        DB::table('lead_distributions')->where('status', 'sent')->update(['status' => 'delivered']);
    }

    public function down(): void
    {
        DB::table('lead_distributions')->where('status', 'delivered')->update(['status' => 'sent']);
        Schema::table('lead_distributions', function (Blueprint $table) {
            $table->string('status', 20)->default('sent')->change();
        });
        Schema::table('lead_distributions', function (Blueprint $table) {
            $table->dropIndex('lead_distributions_supplier_status_index');
            $table->dropColumn(['viewed_at', 'declined_at', 'decline_reason']);
        });
        Schema::dropIfExists('lead_matches');
    }
};
