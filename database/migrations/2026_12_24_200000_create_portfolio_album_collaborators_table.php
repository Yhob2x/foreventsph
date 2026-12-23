<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Event collaborators (WP-2.17): an album owner credits another supplier; the credit shows publicly only once
 * that supplier accepts. One row per album and supplier, so an invitation can never be duplicated. Credits
 * never copy media and never count toward a plan's photo cap. History of every change is in audit_logs.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('portfolio_album_collaborators', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('portfolio_album_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_category_id')->nullable()->constrained()->nullOnDelete();
            $table->string('role_label', 60)->nullable();
            $table->string('status', 16)->default('pending');
            $table->foreignId('invited_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('responded_at')->nullable();
            $table->timestamps();
            $table->unique(['portfolio_album_id', 'supplier_id'], 'album_collaborators_album_supplier_unique');
            $table->index(['supplier_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('portfolio_album_collaborators');
    }
};
