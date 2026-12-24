<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Starter lists an admin changed (WP-6.7). A type without a row here uses the lists in EventPlanStarter. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('event_plan_starters', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_type_id')->unique()->constrained()->cascadeOnDelete();
            $table->json('content');
            $table->foreignId('updated_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_plan_starters');
    }
};
