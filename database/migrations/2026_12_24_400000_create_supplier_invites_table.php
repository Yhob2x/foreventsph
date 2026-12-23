<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Supplier team invitations (audit R13). Only a SHA-256 hash of the link token is stored, so a
 * database leak does not leak working invite links. The legacy `staff` role becomes `editor`.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_invites', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->string('email', 254);
            $table->string('role', 32)->default('editor');
            $table->char('token_hash', 64)->unique();
            $table->foreignId('invited_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('expires_at');
            $table->timestamp('accepted_at')->nullable();
            $table->foreignId('accepted_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();

            $table->index(['supplier_id', 'email']);
        });

        DB::table('supplier_users')->where('role', 'staff')->update(['role' => 'editor']);
    }

    public function down(): void
    {
        DB::table('supplier_users')->where('role', 'editor')->update(['role' => 'staff']);
        Schema::dropIfExists('supplier_invites');
    }
};
