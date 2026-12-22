<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->char('ulid', 26)->nullable()->after('id');
            $table->string('status', 32)->default('active')->after('remember_token');
            $table->timestamp('last_login_at')->nullable();
            $table->text('two_factor_secret')->nullable();
            $table->text('two_factor_recovery_codes')->nullable();
            $table->timestamp('two_factor_confirmed_at')->nullable();
            $table->timestamp('deletion_requested_at')->nullable();
            $table->softDeletes();
        });

        // Backfill existing rows before the column becomes NOT NULL.
        DB::table('users')->whereNull('ulid')->orderBy('id')->each(function (object $user): void {
            DB::table('users')->where('id', $user->id)->update(['ulid' => (string) Str::ulid()]);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->char('ulid', 26)->nullable(false)->change();
            $table->unique('ulid');
            $table->index('status');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['ulid']);
            $table->dropIndex(['status']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropSoftDeletes();
            $table->dropColumn([
                'ulid', 'status', 'last_login_at', 'two_factor_secret',
                'two_factor_recovery_codes', 'two_factor_confirmed_at', 'deletion_requested_at',
            ]);
        });
    }
};
