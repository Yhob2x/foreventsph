<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** WP-9.55: the inquiry limits look up a mobile number, as they do an email address (BR-112). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supplier_inquiries', function (Blueprint $table) {
            $table->index(['contact_mobile', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::table('supplier_inquiries', function (Blueprint $table) {
            $table->dropIndex(['contact_mobile', 'created_at']);
        });
    }
};
