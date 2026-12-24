<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Private files of a plan (WP-6.5): quotations, contracts, receipts. The bytes are on the private disk, never here. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('event_plan_documents', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('event_plan_id')->constrained()->cascadeOnDelete();
            $table->foreignId('uploaded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('event_plan_task_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('event_plan_budget_item_id')->nullable()->constrained()->nullOnDelete();
            $table->string('category', 32);
            // As the planners call it, without the extension.
            $table->string('name', 150);
            $table->string('extension', 8);
            $table->string('path');
            $table->unsignedInteger('size_bytes');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_plan_documents');
    }
};
