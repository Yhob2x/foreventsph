<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Editorial spotlight (recognition audit R-3): suppliers the foreventsPh team picks for a time window, labeled
 * "Editor's pick". Never sold and never plan-gated, so kept apart from paid featured_placements. Who chose a
 * supplier and why is in audit_logs. Rows are history.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('editorial_picks', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_id')->constrained()->restrictOnDelete();
            $table->string('kind', 32);
            $table->timestamp('starts_at');
            $table->timestamp('ends_at');
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['starts_at', 'ends_at']);
        });
        MySqlSchema::addCheck('editorial_picks', 'editorial_picks_window_check', '`ends_at` > `starts_at`');
    }

    public function down(): void
    {
        Schema::dropIfExists('editorial_picks');
    }
};
