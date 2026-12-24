<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Event organizer (WP-6.2): the venue and style of an event, and links and services on the inspiration board. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('event_plans', function (Blueprint $table) {
            // Private: often a home address. Never published.
            $table->string('venue_name', 150)->nullable()->after('location_id');
            $table->boolean('is_budget_flexible')->default(false)->after('budget_total');
            $table->string('style', 60)->nullable()->after('theme');
            $table->string('setting', 32)->nullable()->after('style');
            $table->json('colors')->nullable()->after('setting');
        });
        Schema::table('event_plan_inspirations', function (Blueprint $table) {
            // A link the planners saved for themselves. Nothing is fetched from it and it is never published.
            $table->string('link_url', 500)->nullable()->after('notes');
            $table->foreignId('supplier_category_id')->nullable()->after('portfolio_item_id')->constrained()->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('event_plan_inspirations', function (Blueprint $table) {
            $table->dropConstrainedForeignId('supplier_category_id');
            $table->dropColumn('link_url');
        });
        Schema::table('event_plans', fn (Blueprint $table) => $table->dropColumn(['venue_name', 'is_budget_flexible', 'style', 'setting', 'colors']));
    }
};
