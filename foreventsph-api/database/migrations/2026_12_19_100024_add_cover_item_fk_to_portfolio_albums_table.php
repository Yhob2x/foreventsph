<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('portfolio_albums', function (Blueprint $table) {
            $table->foreignId('cover_portfolio_item_id')->nullable()->after('event_month')
                ->constrained('portfolio_items')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('portfolio_albums', function (Blueprint $table) {
            $table->dropConstrainedForeignId('cover_portfolio_item_id');
        });
    }
};
