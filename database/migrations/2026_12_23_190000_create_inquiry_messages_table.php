<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Inquiry messages (WP-2.6, REQ-M18-02): a short text exchange inside one inquiry, and the message as a
 * content report target. Additive. Soft delete is moderation: an admin removed the message.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inquiry_messages', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_inquiry_id')->constrained()->cascadeOnDelete();
            $table->foreignId('sender_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('sender_role', 32);
            $table->text('body');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['supplier_inquiry_id', 'created_at']);
        });

        Schema::table('content_reports', function (Blueprint $table) {
            $table->foreignId('inquiry_message_id')->nullable()->after('portfolio_item_id')->constrained()->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('content_reports', function (Blueprint $table) {
            $table->dropForeign(['inquiry_message_id']);
            $table->dropColumn('inquiry_message_id');
        });
        Schema::dropIfExists('inquiry_messages');
    }
};
