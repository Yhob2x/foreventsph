<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Metadata only: no binaries in MySQL (blueprint §15).
        Schema::create('media_assets', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('uploaded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('collection', 32);
            $table->string('disk', 32);
            $table->string('path', 500);
            $table->string('visibility', 32)->default('private');
            $table->string('mime_type', 100);
            $table->unsignedBigInteger('size_bytes');
            $table->unsignedInteger('width')->nullable();
            $table->unsignedInteger('height')->nullable();
            $table->char('checksum_sha256', 64);
            $table->json('variants')->nullable();
            $table->string('processing_status', 32)->default('pending');
            $table->string('processing_error', 500)->nullable();
            $table->timestamp('exif_stripped_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['supplier_id', 'collection']);
            $table->index('checksum_sha256');
            $table->index('processing_status');
        });

        MySqlSchema::addCheck('media_assets', 'media_assets_portfolio_size_check',
            "`collection` <> 'portfolio' OR `size_bytes` <= 10485760");
    }

    public function down(): void
    {
        Schema::dropIfExists('media_assets');
    }
};
