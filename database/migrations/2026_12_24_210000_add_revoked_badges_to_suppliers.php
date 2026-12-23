<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Badges an admin removed from a supplier (recognition audit R-2, owner decision D-7). A JSON list of badge keys on
 * the supplier row, so public lists read it without an extra query. Who, when and why is in audit_logs.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('suppliers', function (Blueprint $table) {
            $table->json('revoked_badges')->nullable()->after('response_sample');
        });
    }

    public function down(): void
    {
        Schema::table('suppliers', function (Blueprint $table) {
            $table->dropColumn('revoked_badges');
        });
    }
};
