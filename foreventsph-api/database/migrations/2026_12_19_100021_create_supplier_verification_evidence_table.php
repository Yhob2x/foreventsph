<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Proof of business activity only; no government ID is required or accepted (approved OD-02).
        Schema::create('supplier_verification_evidence', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_verification_id')->constrained()->cascadeOnDelete();
            $table->string('evidence_type', 32);
            $table->string('url', 500)->nullable();
            $table->foreignId('media_asset_id')->nullable()->constrained()->nullOnDelete();
            $table->string('note', 500)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_verification_evidence');
    }
};
