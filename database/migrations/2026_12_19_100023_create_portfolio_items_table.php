<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('portfolio_items', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->foreignId('portfolio_album_id')->nullable()->constrained()->nullOnDelete();
            $table->string('item_type', 32)->default('image');
            $table->foreignId('media_asset_id')->nullable()->unique()->constrained()->restrictOnDelete();
            $table->string('external_video_url', 500)->nullable();
            $table->string('caption', 300)->nullable();
            $table->string('alt_text', 300)->nullable();
            $table->string('visibility', 32)->default('visible');
            $table->string('moderation_status', 32)->default('approved');
            $table->timestamp('rights_attested_at');
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['supplier_id', 'visibility', 'sort_order']);
            $table->index(['portfolio_album_id', 'sort_order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('portfolio_items');
    }
};
