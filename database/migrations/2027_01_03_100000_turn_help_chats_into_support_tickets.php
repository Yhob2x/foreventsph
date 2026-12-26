<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Support tickets (WP-9.18). A help chat of WP-9.15 becomes a ticket, so admins keep one inbox and nobody loses a
 * conversation. An account can now have many tickets; a visitor still has one per browser.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('support_threads', function (Blueprint $table) {
            // First: MySQL needs an index for the foreign key before the unique one can go.
            $table->index(['user_id', 'last_message_at']);
            $table->dropUnique(['user_id']);
            $table->string('ticket_number', 16)->nullable()->unique()->after('ulid');
            $table->string('category', 32)->default('other')->after('visitor_token_hash');
            $table->string('subject', 150)->default('Question from Help')->after('category');
            $table->string('priority', 16)->default('normal')->after('subject');
            $table->foreignId('assigned_admin_id')->nullable()->after('status')->constrained('users')->nullOnDelete();
            $table->timestamp('first_response_at')->nullable()->after('last_message_at');
            $table->timestamp('resolved_at')->nullable()->after('first_response_at');
            $table->timestamp('closed_at')->nullable()->after('resolved_at');
            $table->index('created_at');
        });
        Schema::table('support_messages', function (Blueprint $table) {
            $table->boolean('is_internal_note')->default(false)->after('from_admin');
        });
        Schema::create('support_attachments', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('support_message_id')->constrained()->cascadeOnDelete();
            $table->foreignId('uploaded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('name', 150);
            $table->string('extension', 8);
            $table->string('path');
            $table->unsignedBigInteger('size_bytes');
            $table->timestamps();
        });

        DB::table('support_threads')->orderBy('id')->each(function (object $thread): void {
            $answered = DB::table('support_messages')->where('support_thread_id', $thread->id)->where('from_admin', true)->min('created_at');
            DB::table('support_threads')->where('id', $thread->id)->update([
                'ticket_number' => 'FP-'.strtoupper(Str::random(12)),
                'first_response_at' => $answered,
                'closed_at' => $thread->status === 'closed' ? $thread->updated_at : null,
                'status' => match ($thread->status) {
                    'answered' => 'waiting_for_customer',
                    'closed' => 'closed',
                    default => $answered === null ? 'new' : 'waiting_for_admin',
                },
            ]);
            // An answered chat was read by an admin; only the waiting ones count as unread.
            if ($thread->status !== 'waiting') {
                DB::table('support_messages')->where('support_thread_id', $thread->id)->where('from_admin', false)->whereNull('read_at')->update(['read_at' => $thread->updated_at]);
            }
        });

        $this->grantSupport();
    }

    public function down(): void
    {
        // The older code shows every message to the person, so notes must go; and it knows one chat per account.
        DB::table('support_messages')->where('is_internal_note', true)->delete();
        DB::table('support_messages')->where('from_admin', false)->update(['read_at' => null]);
        foreach (DB::table('support_threads')->whereNotNull('user_id')->groupBy('user_id')->havingRaw('count(*) > 1')->pluck('user_id') as $user) {
            $ids = DB::table('support_threads')->where('user_id', $user)->orderByDesc('last_message_at')->pluck('id');
            DB::table('support_messages')->whereIn('support_thread_id', $ids)->update(['support_thread_id' => $ids->first()]);
            DB::table('support_threads')->whereIn('id', $ids->slice(1))->delete();
        }
        DB::table('support_threads')->where('status', 'waiting_for_customer')->update(['status' => 'answered']);
        DB::table('support_threads')->where('status', 'resolved')->update(['status' => 'closed']);
        DB::table('support_threads')->whereNotIn('status', ['answered', 'closed'])->update(['status' => 'waiting']);

        Schema::dropIfExists('support_attachments');
        Schema::table('support_messages', fn (Blueprint $table) => $table->dropColumn('is_internal_note'));
        Schema::table('support_threads', function (Blueprint $table) {
            $table->unique('user_id');
            $table->dropIndex(['user_id', 'last_message_at']);
            $table->dropIndex(['created_at']);
            $table->dropUnique(['ticket_number']);
            $table->dropConstrainedForeignId('assigned_admin_id');
            $table->dropColumn(['ticket_number', 'category', 'subject', 'priority', 'first_response_at', 'resolved_at', 'closed_at']);
        });
        if (Permission::query()->where('name', 'support.manage')->delete() > 0) {
            app(PermissionRegistrar::class)->forgetCachedPermissions();
        }
    }

    /** Installs that are already seeded get the permission here; RoleSeeder gives it to a new install. */
    private function grantSupport(): void
    {
        $roles = Role::query()->with('permissions')->where('guard_name', 'web')->whereIn('name', ['admin', 'super_admin'])->get();
        if ($roles->isEmpty()) {
            return;
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        Permission::findOrCreate('support.manage', 'web');
        $roles->each(fn (Role $role) => $role->givePermissionTo('support.manage'));
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
