<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** WP-8.2: a package can cover a whole event, shown with one of the business's albums; a plan can have an organizer. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supplier_packages', function (Blueprint $table) {
            $table->foreignId('full_event_type_id')->nullable()->after('supplier_service_id')->constrained('event_types')->nullOnDelete();
            $table->foreignId('portfolio_album_id')->nullable()->after('full_event_type_id')->constrained()->nullOnDelete();
        });
        Schema::table('event_plans', function (Blueprint $table) {
            $table->foreignId('organizer_supplier_id')->nullable()->after('owner_user_id')->constrained('suppliers')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('event_plans', fn (Blueprint $table) => $table->dropConstrainedForeignId('organizer_supplier_id'));
        Schema::table('supplier_packages', function (Blueprint $table) {
            $table->dropConstrainedForeignId('portfolio_album_id');
            $table->dropConstrainedForeignId('full_event_type_id');
        });
    }
};
