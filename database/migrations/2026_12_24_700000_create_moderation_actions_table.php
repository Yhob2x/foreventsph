<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Decisions against a business or an account, with the reason its owner can read, and at most one request to
 * review each (O-05, BR-316, BR-317). Decisions made before this table stay without a row: their reasons were
 * written for admins only.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('moderation_actions', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->string('type', 32);
            $table->foreignId('supplier_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('portfolio_item_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('badge', 32)->nullable();
            $table->text('reason');
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('lifted_at')->nullable();
            $table->text('appeal')->nullable();
            $table->foreignId('appealed_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('appealed_at')->nullable();
            $table->text('answer')->nullable();
            $table->foreignId('answered_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('answered_at')->nullable();
            $table->timestamps();

            $table->index(['supplier_id', 'lifted_at']);
            $table->index(['user_id', 'lifted_at']);
            $table->index(['lifted_at', 'answered_at', 'appealed_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('moderation_actions');
    }
};
