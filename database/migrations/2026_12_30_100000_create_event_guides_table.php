<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** WP-5.2: planning guides written by administrators. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('event_guides', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 140)->unique();
            $table->string('title', 120);
            $table->string('summary', 300);
            $table->text('body'); // plain text: blank line = paragraph, "## " = heading, "- " = list item
            $table->foreignId('event_type_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('supplier_category_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('published_at')->nullable()->index(); // null = draft
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_guides');
    }
};
