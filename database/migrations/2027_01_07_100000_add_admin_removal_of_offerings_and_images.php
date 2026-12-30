<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** An admin can take one package, service, logo or cover offline, with a reason its owner reads (WP-9.33, BR-316). */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['supplier_packages', 'supplier_services'] as $name) {
            // Set: an admin took it offline, and its owner cannot show it again.
            Schema::table($name, fn (Blueprint $table) => $table->timestamp('removed_at')->nullable());
        }
        Schema::table('moderation_actions', function (Blueprint $table) {
            $table->foreignId('supplier_package_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_service_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('image', 16)->nullable(); // logo or cover
        });
    }

    public function down(): void
    {
        Schema::table('moderation_actions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('supplier_package_id');
            $table->dropConstrainedForeignId('supplier_service_id');
            $table->dropColumn('image');
        });
        foreach (['supplier_packages', 'supplier_services'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn('removed_at'));
        }
    }
};
