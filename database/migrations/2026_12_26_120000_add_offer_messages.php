<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Messages on an offer (WP-8.3, BR-171): a message belongs to an inquiry or to a lead, never to both. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('inquiry_messages', function (Blueprint $table) {
            $table->unsignedBigInteger('supplier_inquiry_id')->nullable()->change();
            $table->foreignId('lead_distribution_id')->nullable()->after('supplier_inquiry_id')->constrained()->cascadeOnDelete();
            $table->index(['lead_distribution_id', 'created_at']);
        });
    }

    public function down(): void
    {
        DB::table('inquiry_messages')->whereNull('supplier_inquiry_id')->delete();
        Schema::table('inquiry_messages', function (Blueprint $table) {
            $table->dropForeign(['lead_distribution_id']);
            $table->dropIndex(['lead_distribution_id', 'created_at']);
            $table->dropColumn('lead_distribution_id');
            $table->unsignedBigInteger('supplier_inquiry_id')->nullable(false)->change();
        });
    }
};
