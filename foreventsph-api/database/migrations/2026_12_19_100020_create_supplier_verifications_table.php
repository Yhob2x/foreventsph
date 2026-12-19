<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_verifications', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_id')->constrained()->restrictOnDelete();
            $table->string('status', 32)->default('pending');
            $table->foreignId('submitted_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('submitted_at');
            $table->text('supplier_note')->nullable();
            $table->foreignId('reviewed_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('decision_reason')->nullable();
            $table->date('evidence_purge_after')->nullable();
            $table->boolean('is_disputed')->default(false);
            $table->timestamps();

            $table->index(['supplier_id', 'created_at']);
            $table->index(['status', 'submitted_at']);
            $table->index('evidence_purge_after');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_verifications');
    }
};
