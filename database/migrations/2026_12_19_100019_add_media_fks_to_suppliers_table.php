<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('suppliers', function (Blueprint $table) {
            $table->foreignId('logo_media_asset_id')->nullable()->after('years_in_business')
                ->constrained('media_assets')->nullOnDelete();
            $table->foreignId('cover_media_asset_id')->nullable()->after('logo_media_asset_id')
                ->constrained('media_assets')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('suppliers', function (Blueprint $table) {
            $table->dropConstrainedForeignId('logo_media_asset_id');
            $table->dropConstrainedForeignId('cover_media_asset_id');
        });
    }
};
