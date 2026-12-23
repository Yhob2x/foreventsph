<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Supplier rankings (owner request 2026-12-24): an admin can leave a business out of every public ranking after
 * confirmed abuse, with a reason (audited). Additive.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('suppliers', function (Blueprint $table) {
            $table->timestamp('rankings_excluded_at')->nullable()->after('views_30d');
            $table->string('rankings_exclusion_reason', 500)->nullable()->after('rankings_excluded_at');
        });
    }

    public function down(): void
    {
        Schema::table('suppliers', function (Blueprint $table) {
            $table->dropColumn(['rankings_excluded_at', 'rankings_exclusion_reason']);
        });
    }
};
