<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * WP-3.4 (MASTER_BLUEPRINT §8.5, BR-171, DATABASE_DESIGN `lead_distributions` contact-share columns).
 * The grant lives on the supplier's lead (one per request and supplier, so the existing UK keeps it unique);
 * no contact data is copied: the supplier reads the customer's current account contact while the share
 * exists. The consent wording version is recorded with it (§14.3). `accepted_at` on proposals (BR-182).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lead_distributions', function (Blueprint $table) {
            $table->timestamp('contact_shared_at')->nullable()->after('decline_reason');
            $table->string('contact_shared_via', 32)->nullable()->after('contact_shared_at');
            $table->foreignId('contact_shared_by_user_id')->nullable()->after('contact_shared_via')->constrained('users')->nullOnDelete();
            $table->foreignId('contact_share_consent_text_id')->nullable()->after('contact_shared_by_user_id')->constrained('consent_texts');
        });
        MySqlSchema::addCheck('lead_distributions', 'lead_distributions_contact_shared_check',
            '(contact_shared_at IS NULL) = (contact_shared_via IS NULL) AND (contact_shared_at IS NULL) = (contact_share_consent_text_id IS NULL)');

        Schema::table('supplier_proposals', function (Blueprint $table) {
            $table->timestamp('accepted_at')->nullable()->after('viewed_at');
        });
    }

    public function down(): void
    {
        Schema::table('supplier_proposals', function (Blueprint $table) {
            $table->dropColumn('accepted_at');
        });
        MySqlSchema::dropCheck('lead_distributions', 'lead_distributions_contact_shared_check');
        Schema::table('lead_distributions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('contact_share_consent_text_id');
            $table->dropConstrainedForeignId('contact_shared_by_user_id');
            $table->dropColumn(['contact_shared_at', 'contact_shared_via']);
        });
    }
};
