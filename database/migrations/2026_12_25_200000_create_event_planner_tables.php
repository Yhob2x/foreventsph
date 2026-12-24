<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Event planner (WP-6.1, ADR-0008). A plan and everything under it is private to its owner and members.
 * What others may see is only a published snapshot (`event_plan_template_versions.snapshot`).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('event_plans', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('owner_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('event_type_id')->constrained()->restrictOnDelete();
            $table->string('title', 150);
            $table->string('theme', 100)->nullable();
            $table->text('description')->nullable();
            $table->date('event_date')->nullable();
            $table->boolean('is_date_confirmed')->default(false);
            $table->foreignId('location_id')->nullable()->constrained()->restrictOnDelete();
            $table->unsignedSmallInteger('guest_count')->nullable();
            $table->decimal('budget_total', 12, 2)->nullable();
            $table->char('currency', 3)->default('PHP');
            // Where a copy came from. Title and name are kept, so attribution survives the original (its creator's purge clears the name).
            $table->unsignedBigInteger('source_template_id')->nullable()->index();
            $table->unsignedInteger('source_version')->nullable();
            $table->string('source_title', 150)->nullable();
            $table->string('source_creator_name', 80)->nullable();
            // Never shown. Finds the copies whose creator name must go with the creator's account, also when the original is gone.
            $table->foreignId('source_creator_id')->nullable()->constrained('users')->nullOnDelete();
            // The client's key for one create or copy: a repeated request finds this plan instead of making another.
            $table->char('request_key', 36);
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['owner_user_id', 'request_key']);
            $table->index(['owner_user_id', 'deleted_at', 'updated_at']);
            $table->index('created_at');
        });
        MySqlSchema::addCheck('event_plans', 'event_plans_values_check',
            '(`guest_count` IS NULL OR `guest_count` > 0) AND (`budget_total` IS NULL OR `budget_total` >= 0)');

        // Members and pending invites. The owner is event_plans.owner_user_id, never a row here.
        Schema::create('event_plan_members', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('event_plan_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('role', 32);
            $table->string('email', 254);
            $table->char('token_hash', 64)->nullable()->unique();
            $table->foreignId('invited_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('accepted_at')->nullable();
            $table->timestamps();

            $table->unique(['event_plan_id', 'user_id']);
            $table->unique(['event_plan_id', 'email']);
        });

        Schema::create('event_plan_tasks', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('event_plan_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_category_id')->nullable()->constrained()->nullOnDelete();
            $table->string('category', 60);
            $table->string('title', 150);
            $table->text('notes')->nullable();
            $table->date('due_date')->nullable();
            // Set while the date follows the event date; a date picked by hand clears it.
            $table->unsignedSmallInteger('days_before')->nullable();
            $table->foreignId('assigned_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('completed_at')->nullable();
            $table->foreignId('completed_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamp('reminded_at')->nullable();
            $table->timestamps();

            $table->index(['event_plan_id', 'sort_order']);
            $table->index(['completed_at', 'due_date', 'reminded_at'], 'event_plan_tasks_due_index');
        });

        Schema::create('event_plan_budget_items', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('event_plan_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_category_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name', 100);
            $table->decimal('planned_amount', 12, 2)->nullable();
            $table->decimal('actual_amount', 12, 2)->nullable();
            $table->string('payment_status', 32)->default('unpaid');
            $table->text('quote_notes')->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['event_plan_id', 'sort_order']);
        });
        MySqlSchema::addCheck('event_plan_budget_items', 'event_plan_budget_items_amounts_check',
            '(`planned_amount` IS NULL OR `planned_amount` >= 0) AND (`actual_amount` IS NULL OR `actual_amount` >= 0)');

        Schema::create('event_plan_milestones', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('event_plan_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 32)->default('milestone');
            $table->string('title', 150);
            $table->text('notes')->nullable();
            $table->date('due_date')->nullable();
            $table->unsignedSmallInteger('days_before')->nullable();
            $table->boolean('is_confirmed')->default(false);
            $table->timestamp('completed_at')->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamp('reminded_at')->nullable();
            $table->timestamps();

            $table->index(['event_plan_id', 'due_date']);
            $table->index(['completed_at', 'due_date', 'reminded_at'], 'event_plan_milestones_due_index');
        });

        Schema::create('event_plan_suppliers', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('event_plan_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_category_id')->nullable()->constrained()->nullOnDelete();
            $table->string('status', 32)->default('shortlisted');
            $table->text('notes')->nullable();
            // True for a supplier brought in by "Use this plan", not chosen by these planners.
            $table->boolean('is_from_copy')->default(false);
            $table->timestamps();

            $table->unique(['event_plan_id', 'supplier_id']);
            $table->index('created_at');
        });

        Schema::create('event_plan_inspirations', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('event_plan_id')->constrained()->cascadeOnDelete();
            // A reference to a supplier's public photo; the picture itself is never copied.
            $table->foreignId('portfolio_item_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('title', 150)->nullable();
            $table->string('group_name', 60)->nullable();
            $table->text('notes')->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();

            $table->unique(['event_plan_id', 'portfolio_item_id']);
            $table->index(['event_plan_id', 'sort_order']);
        });

        Schema::create('event_plan_activities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_plan_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('action', 48);
            $table->string('subject', 150)->nullable();
            $table->timestamp('created_at')->nullable();

            $table->index(['event_plan_id', 'id']);
            $table->index(['created_at', 'user_id']);
        });

        // The public side of a plan: one row per plan, listing columns copied from its live version.
        Schema::create('event_plan_templates', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->string('slug', 100)->unique();
            $table->foreignId('event_plan_id')->unique()->constrained()->cascadeOnDelete();
            $table->foreignId('owner_user_id')->constrained('users')->cascadeOnDelete();
            $table->string('visibility', 32)->default('private');
            $table->unsignedBigInteger('live_version_id')->nullable();
            $table->string('creator_name', 80);
            $table->string('title', 150);
            $table->string('theme', 100)->nullable();
            $table->foreignId('event_type_id')->constrained()->restrictOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->restrictOnDelete();
            $table->unsignedSmallInteger('guest_count')->nullable();
            $table->decimal('budget_total', 12, 2)->nullable();
            $table->char('currency', 3)->default('PHP');
            $table->unsignedTinyInteger('supplier_category_count')->default(0);
            $table->foreignId('cover_portfolio_item_id')->nullable()->constrained('portfolio_items')->nullOnDelete();
            $table->unsignedInteger('copies_count')->default(0);
            $table->unsignedInteger('views_count')->default(0);
            $table->timestamp('published_at')->nullable();
            $table->timestamp('hidden_at')->nullable();
            $table->string('hidden_reason', 500)->nullable();
            $table->timestamps();

            $table->index(['visibility', 'hidden_at', 'published_at'], 'event_plan_templates_listing_index');
            $table->index(['visibility', 'hidden_at', 'copies_count'], 'event_plan_templates_popular_index');
        });
        Schema::table('event_plans', function (Blueprint $table) {
            $table->foreign('source_template_id')->references('id')->on('event_plan_templates')->nullOnDelete();
        });

        Schema::create('event_plan_template_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_plan_template_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('version');
            $table->string('visibility', 32);
            $table->string('status', 32);
            $table->json('snapshot');
            $table->foreignId('submitted_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('consented_at');
            $table->foreignId('reviewed_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->string('review_reason', 500)->nullable();
            $table->timestamps();

            $table->unique(['event_plan_template_id', 'version'], 'event_plan_template_versions_unique');
            $table->index(['status', 'created_at']);
        });

        // De-duplication only (pruned after two days), and the daily totals analytics reads.
        Schema::create('event_plan_template_views', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_plan_template_id')->constrained()->cascadeOnDelete();
            $table->char('visitor_hash', 64);
            $table->date('viewed_on');
            $table->timestamp('created_at')->nullable();
            $table->unique(['event_plan_template_id', 'visitor_hash'], 'event_plan_template_views_unique');
            $table->index('viewed_on');
        });
        Schema::create('event_plan_template_daily_views', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_plan_template_id')->constrained()->cascadeOnDelete();
            $table->date('viewed_on');
            $table->unsignedInteger('views')->default(0);
            $table->unique(['event_plan_template_id', 'viewed_on'], 'event_plan_template_daily_views_unique');
            $table->index('viewed_on');
        });

        Schema::table('content_reports', function (Blueprint $table) {
            $table->foreignId('event_plan_template_id')->nullable()->after('inquiry_message_id')->constrained()->cascadeOnDelete();
        });
        Schema::table('supplier_inquiries', function (Blueprint $table) {
            $table->foreignId('event_plan_id')->nullable()->after('customer_user_id')->constrained()->nullOnDelete();
        });
        Schema::table('users', function (Blueprint $table) {
            $table->timestamp('plan_publishing_suspended_at')->nullable()->after('status');
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('plan_publishing_suspended_at'));
        Schema::table('supplier_inquiries', fn (Blueprint $table) => $table->dropConstrainedForeignId('event_plan_id'));
        Schema::table('content_reports', fn (Blueprint $table) => $table->dropConstrainedForeignId('event_plan_template_id'));
        Schema::table('event_plans', fn (Blueprint $table) => $table->dropForeign(['source_template_id']));
        foreach (['template_daily_views', 'template_views', 'template_versions', 'templates', 'activities', 'inspirations', 'suppliers', 'milestones', 'budget_items', 'tasks', 'members'] as $name) {
            Schema::dropIfExists("event_plan_{$name}");
        }
        Schema::dropIfExists('event_plans');
    }
};
