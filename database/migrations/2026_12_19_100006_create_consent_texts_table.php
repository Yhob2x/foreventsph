<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('consent_texts', function (Blueprint $table) {
            $table->id();
            $table->string('consent_key', 64);
            $table->string('version', 32);
            $table->text('body');
            $table->char('body_sha256', 64);
            $table->timestamp('effective_at');
            $table->timestamp('retired_at')->nullable();
            $table->timestamps();

            $table->unique(['consent_key', 'version']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('consent_texts');
    }
};
