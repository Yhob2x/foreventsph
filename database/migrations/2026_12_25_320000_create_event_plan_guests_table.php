<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Guest list (WP-6.4). Data about people who do not use foreventsPh themselves, so it holds no phone number, email
 * or address, only the owner, administrators and editors of a plan see it, and it goes with the plan.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('event_plan_guests', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('event_plan_id')->constrained()->cascadeOnDelete();
            $table->string('name', 120);
            $table->string('group_name', 60)->nullable();
            // One row can stand for a family: how many seats it needs.
            $table->unsignedSmallInteger('seats')->default(1);
            $table->string('reply', 32)->default('not_invited');
            $table->string('dietary', 150)->nullable();
            $table->string('table_name', 60)->nullable();
            $table->text('notes')->nullable();
            $table->timestamp('attended_at')->nullable();
            $table->timestamps();

            $table->index(['event_plan_id', 'name']);
        });
        MySqlSchema::addCheck('event_plan_guests', 'event_plan_guests_seats_check', '`seats` > 0');
    }

    public function down(): void
    {
        Schema::dropIfExists('event_plan_guests');
    }
};
