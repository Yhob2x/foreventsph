<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('suppliers', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->string('slug', 160)->unique();
            $table->string('name', 150);
            $table->string('tagline', 160)->nullable();
            $table->text('description')->nullable();
            $table->foreignId('base_location_id')->nullable()->constrained('locations')->restrictOnDelete();
            $table->string('address_line', 255)->nullable();
            $table->boolean('show_address')->default(false);
            $table->string('public_email', 255)->nullable();
            $table->string('public_phone', 20)->nullable();
            $table->string('facebook_url', 255)->nullable();
            $table->string('instagram_url', 255)->nullable();
            $table->string('tiktok_url', 255)->nullable();
            $table->string('website_url', 255)->nullable();
            $table->unsignedSmallInteger('years_in_business')->nullable();
            // logo_media_asset_id / cover_media_asset_id are added after media_assets exists.
            $table->string('status', 32)->default('draft');
            $table->text('status_reason')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('published_at')->nullable();
            $table->timestamp('suspended_at')->nullable();
            $table->string('verification_status', 32)->default('not_submitted');
            $table->timestamp('verified_at')->nullable();
            $table->unsignedTinyInteger('completeness_score')->default(0);
            $table->decimal('min_package_price', 12, 2)->nullable();
            $table->timestamp('last_activity_at')->nullable();
            $table->unsignedInteger('views_30d')->default(0);
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['status', 'deleted_at', 'verification_status']);
            $table->index('name');
            $table->index('published_at');
            $table->index('min_package_price');
        });

        MySqlSchema::addCheck('suppliers', 'suppliers_completeness_score_check', '`completeness_score` BETWEEN 0 AND 100');
    }

    public function down(): void
    {
        Schema::dropIfExists('suppliers');
    }
};
