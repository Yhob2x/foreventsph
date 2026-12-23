<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** WP-4.4: labeled placements, scheduled by an admin (P4-7). They never change organic order. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('featured_placements', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_id')->constrained()->restrictOnDelete();
            $table->string('slot', 32)->default('search_top');
            $table->foreignId('supplier_category_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->restrictOnDelete();
            $table->timestamp('starts_at');
            $table->timestamp('ends_at');
            $table->string('label', 32)->default('Featured');
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['slot', 'starts_at', 'ends_at'], 'featured_placements_slot_window_index');
        });
        MySqlSchema::addCheck('featured_placements', 'featured_placements_window_check', '`ends_at` > `starts_at`');
    }

    public function down(): void
    {
        Schema::dropIfExists('featured_placements');
    }
};
