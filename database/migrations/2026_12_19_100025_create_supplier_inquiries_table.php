<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // customer_user_id is added in Phase 2 (customer accounts). Contact and event data are private.
        Schema::create('supplier_inquiries', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_id')->constrained()->restrictOnDelete();
            $table->foreignId('supplier_package_id')->nullable()->constrained()->nullOnDelete();
            $table->string('contact_name', 150);
            $table->string('contact_email', 255)->nullable();
            $table->string('contact_mobile', 20)->nullable();
            $table->string('preferred_contact_method', 32)->nullable();
            $table->timestamp('contact_verified_at')->nullable();
            $table->foreignId('event_type_id')->nullable()->constrained()->restrictOnDelete();
            $table->date('event_date')->nullable();
            $table->foreignId('location_id')->nullable()->constrained()->restrictOnDelete();
            $table->unsignedSmallInteger('guest_count')->nullable();
            $table->decimal('budget', 12, 2)->nullable();
            $table->text('message');
            $table->string('status', 32)->default('new');
            $table->string('outcome', 32)->nullable();
            $table->timestamp('viewed_at')->nullable();
            $table->timestamp('responded_at')->nullable();
            $table->timestamp('closed_at')->nullable();
            $table->foreignId('consent_text_id')->constrained()->restrictOnDelete();
            $table->timestamp('consent_given_at');
            $table->char('ip_hash', 64)->nullable();
            $table->unsignedTinyInteger('spam_score')->default(0);
            $table->boolean('is_spam_flagged')->default(false);
            $table->timestamp('anonymized_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['supplier_id', 'status', 'created_at']);
            $table->index(['contact_email', 'created_at']);
            $table->index(['ip_hash', 'created_at']);
        });

        MySqlSchema::addCheck('supplier_inquiries', 'supplier_inquiries_values_check',
            '(`guest_count` IS NULL OR `guest_count` > 0) AND (`budget` IS NULL OR `budget` >= 0) AND `spam_score` <= 100');
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_inquiries');
    }
};
