<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "Best of the month" (owner request 2026-12-24): an admin-published ranking of public work by the
 * appreciations it got in one Manila calendar month. Publishing freezes the list into entries. Never sold,
 * and never used by search or the feed order.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('monthly_rankings', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->char('month', 7)->unique(); // YYYY-MM, Asia/Manila calendar month
            $table->string('title', 120);
            // Portfolio item ids the admin left out before publishing.
            $table->json('excluded_item_ids')->nullable();
            // Suppliers last told they are on this month's list, so one that loses its place can be told too.
            $table->json('notified_supplier_ids')->nullable();
            $table->timestamp('published_at')->nullable();
            $table->foreignId('published_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('monthly_ranking_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('monthly_ranking_id')->constrained()->cascadeOnDelete();
            $table->foreignId('portfolio_item_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('rank');
            $table->unsignedInteger('appreciations_in_month');
            $table->timestamps();
            $table->unique(['monthly_ranking_id', 'rank']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('monthly_ranking_entries');
        Schema::dropIfExists('monthly_rankings');
    }
};
