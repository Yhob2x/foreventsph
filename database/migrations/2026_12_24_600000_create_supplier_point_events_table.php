<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Private supplier points (owner decision 2026-12-24): one row per real action, derived from existing tables by
 * `suppliers:award-points`. Rows are never deleted when content is removed (points are never lost), and the unique key
 * stops the same source from earning twice. `week_start` is the Manila Monday of `occurred_at`, for caps and streaks.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_point_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 32);
            $table->string('source_type', 40);
            $table->unsignedBigInteger('source_id');
            $table->unsignedSmallInteger('points');
            $table->timestamp('occurred_at');
            $table->date('week_start');
            $table->timestamp('created_at')->nullable();

            $table->unique(['supplier_id', 'kind', 'source_type', 'source_id', 'week_start'], 'supplier_point_events_source_unique');
            $table->index(['supplier_id', 'occurred_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_point_events');
    }
};
