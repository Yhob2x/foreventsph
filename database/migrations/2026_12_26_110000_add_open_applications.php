<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** WP-8.1: a customer can let other verified suppliers apply. An application is a lead with another source. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('event_requests', function (Blueprint $table) {
            $table->boolean('open_to_applications')->default(false)->after('matched_at');
            $table->foreignId('applications_consent_text_id')->nullable()->after('open_to_applications')->constrained('consent_texts');
            $table->timestamp('applications_consent_given_at')->nullable()->after('applications_consent_text_id');
            $table->index(['open_to_applications', 'status'], 'event_requests_applications_status_index');
        });
        Schema::table('lead_distributions', function (Blueprint $table) {
            $table->string('source', 10)->default('matched')->after('supplier_category_id');
        });
    }

    public function down(): void
    {
        Schema::table('lead_distributions', fn (Blueprint $table) => $table->dropColumn('source'));
        Schema::table('event_requests', function (Blueprint $table) {
            $table->dropIndex('event_requests_applications_status_index');
            $table->dropConstrainedForeignId('applications_consent_text_id');
            $table->dropColumn(['open_to_applications', 'applications_consent_given_at']);
        });
    }
};
