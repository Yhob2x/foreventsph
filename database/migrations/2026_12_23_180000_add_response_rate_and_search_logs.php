<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * WP-3.5: supplier response rate (BR-275, refreshed nightly with `views_30d` by `suppliers:refresh-views`)
 * and `search_logs` for admin search insights (technical-impact §8). Search logs hold no user id and no IP;
 * kept 90 days (BR-276, provisional default). Additive only.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('suppliers', function (Blueprint $table) {
            // Null until the sample reaches the minimum (BR-275); 0..1.
            $table->decimal('response_rate', 5, 4)->nullable()->after('views_30d');
            $table->unsignedInteger('response_sample')->default(0)->after('response_rate');
            $table->index('views_30d');
        });

        Schema::create('search_logs', function (Blueprint $table) {
            $table->id();
            $table->string('term', 100)->nullable();
            $table->foreignId('category_id')->nullable()->constrained('supplier_categories')->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained('locations')->nullOnDelete();
            $table->foreignId('event_type_id')->nullable()->constrained('event_types')->nullOnDelete();
            $table->string('view', 16);
            $table->unsignedInteger('result_count');
            $table->date('searched_on');
            $table->timestamp('created_at')->nullable();

            $table->index('searched_on');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('search_logs');
        Schema::table('suppliers', function (Blueprint $table) {
            $table->dropIndex(['views_30d']);
            $table->dropColumn(['response_rate', 'response_sample']);
        });
    }
};
