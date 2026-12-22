<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subscription_plans', function (Blueprint $table) {
            $table->id();
            $table->string('code', 32)->unique();
            $table->string('name', 100);
            $table->text('description')->nullable();
            $table->decimal('price_monthly', 12, 2)->default(0);
            $table->decimal('price_annual', 12, 2)->nullable();
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->boolean('is_public')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        // I-14: at most one default plan (MySQL generated column + unique key).
        MySqlSchema::statement('ALTER TABLE `subscription_plans` ADD COLUMN `default_lock` TINYINT UNSIGNED '
            .'GENERATED ALWAYS AS (CASE WHEN `is_default` = 1 THEN 1 END) STORED, '
            .'ADD UNIQUE KEY `subscription_plans_default_lock_unique` (`default_lock`)');
        MySqlSchema::addCheck('subscription_plans', 'subscription_plans_prices_check',
            '`price_monthly` >= 0 AND (`price_annual` IS NULL OR `price_annual` >= 0)');

        Schema::create('subscription_features', function (Blueprint $table) {
            $table->id();
            $table->string('feature_key', 64)->unique();
            $table->string('name', 100);
            $table->string('description', 255)->nullable();
            $table->string('value_type', 32);
            $table->json('allowed_values')->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('subscription_limits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('subscription_plan_id')->constrained()->cascadeOnDelete();
            $table->foreignId('subscription_feature_id')->constrained()->restrictOnDelete();
            $table->string('value', 64);
            $table->timestamps();

            $table->unique(['subscription_plan_id', 'subscription_feature_id'], 'subscription_limits_plan_feature_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subscription_limits');
        Schema::dropIfExists('subscription_features');
        Schema::dropIfExists('subscription_plans');
    }
};
