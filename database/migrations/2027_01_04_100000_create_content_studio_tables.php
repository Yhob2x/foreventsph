<?php

use App\Models\ConsentText;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\ContentTemplateSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Content Studio (WP-9.19): social media posts made from recorded data. The figures of a post are a stored snapshot,
 * and every approval keeps its own pictures and texts, so an approved post never changes by itself.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Opt-in of the business to being shown in foreventsPh's own posts.
        Schema::table('suppliers', function (Blueprint $table) {
            $table->timestamp('promo_consent_at')->nullable();
            $table->foreignId('promo_consent_text_id')->nullable()->constrained('consent_texts')->restrictOnDelete();
            $table->foreignId('promo_consent_by_user_id')->nullable()->constrained('users')->nullOnDelete();
        });

        Schema::create('content_templates', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->string('seed_key', 64)->nullable()->unique(); // built in: cannot be changed or deleted
            $table->string('name', 100);
            $table->string('description', 255)->nullable();
            $table->string('layout', 32);
            $table->string('palette', 16);
            $table->string('typography', 16);
            $table->json('hidden_sections')->nullable();
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('generated_contents', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->string('title', 150);
            $table->string('category', 32);
            $table->string('type', 40);
            $table->string('status', 16);
            $table->string('status_before_archive', 16)->nullable();
            $table->foreignId('content_template_id')->constrained()->restrictOnDelete();
            $table->string('ratio', 16);
            $table->json('filters');
            $table->json('design');
            $table->json('supplier_ulids')->nullable(); // every business the post names or shows
            $table->text('caption');
            $table->string('caption_style', 16);
            $table->json('hashtags');
            $table->unsignedInteger('version')->default(1); // two admins editing at once
            $table->foreignId('author_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('approved_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('scheduled_for')->nullable();
            $table->timestamp('published_at')->nullable();
            $table->timestamps();

            $table->index(['status', 'updated_at']);
            $table->index(['category', 'created_at']);
            $table->index('created_at');
        });

        Schema::create('content_data_snapshots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('generated_content_id')->constrained()->cascadeOnDelete();
            $table->json('payload');      // what the picture shows
            $table->json('methodology');  // how it was calculated, with the numbers behind it
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('content_approvals', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('generated_content_id')->constrained()->cascadeOnDelete();
            $table->string('action', 24);
            $table->string('note', 500)->nullable();
            $table->foreignId('content_data_snapshot_id')->nullable()->constrained()->nullOnDelete();
            $table->json('frozen')->nullable(); // texts and design as approved
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('generated_content_assets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('generated_content_id')->constrained()->cascadeOnDelete();
            $table->foreignId('content_approval_id')->constrained()->cascadeOnDelete();
            $table->string('ratio', 16);
            $table->unsignedTinyInteger('slide')->default(1);
            $table->unsignedSmallInteger('width');
            $table->unsignedSmallInteger('height');
            $table->string('path');
            $table->unsignedBigInteger('size_bytes');
            $table->char('checksum_sha256', 64);
            $table->timestamp('created_at')->nullable();

            $table->unique(['content_approval_id', 'ratio', 'slide']);
        });

        Schema::create('content_publication_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('generated_content_id')->constrained()->cascadeOnDelete();
            $table->string('channel', 24)->default('facebook');
            $table->string('method', 24)->default('manual');
            $table->timestamp('published_at');
            $table->string('url', 500)->nullable();
            $table->foreignId('recorded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable();
        });

        // Installs that are already seeded; a new install gets these from its seeders.
        $roles = Role::query()->with('permissions')->where('guard_name', 'web')->whereIn('name', ['admin', 'super_admin'])->get();
        if ($roles->isNotEmpty()) {
            app(PermissionRegistrar::class)->forgetCachedPermissions();
            Permission::findOrCreate('content-studio.manage', 'web');
            $roles->each(fn (Role $role) => $role->givePermissionTo('content-studio.manage'));
            app(PermissionRegistrar::class)->forgetCachedPermissions();
        }
        if (ConsentText::query()->exists()) {
            (new ConsentTextSeeder)->run();
        }
        (new ContentTemplateSeeder)->run();
    }

    public function down(): void
    {
        foreach (['content_publication_logs', 'generated_content_assets', 'content_approvals', 'content_data_snapshots', 'generated_contents', 'content_templates'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('suppliers', function (Blueprint $table) {
            $table->dropConstrainedForeignId('promo_consent_by_user_id');
            $table->dropConstrainedForeignId('promo_consent_text_id');
            $table->dropColumn('promo_consent_at');
        });
        if (Permission::query()->where('name', 'content-studio.manage')->delete() > 0) {
            app(PermissionRegistrar::class)->forgetCachedPermissions();
        }
    }
};
