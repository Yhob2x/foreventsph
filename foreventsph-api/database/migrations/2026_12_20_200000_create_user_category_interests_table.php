<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Categories a signed-in user picked during onboarding (WP-2.1). They target the user's own
 * "For you" feed only; they never change organic ranking for anyone else.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_category_interests', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_category_id')->constrained()->cascadeOnDelete();
            $table->timestamps();
            $table->primary(['user_id', 'supplier_category_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_category_interests');
    }
};
