<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** WP-4.8: saved replies and branded quotations (plan features and tables), and the free trial of Pro. Only adds. */
return new class extends Migration
{
    private const FEATURES = ['replies.saved' => ['Saved replies', 90], 'quotations.branded' => ['Quotations with their logo', 100]];

    public function up(): void
    {
        Schema::create('supplier_saved_replies', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->string('title', 80);
            $table->string('body', 1000);
            $table->timestamps();
        });

        Schema::create('supplier_quotations', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            // Where the customer's name came from, so it is erased there and here together (BR-291).
            $table->foreignId('supplier_inquiry_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('supplier_proposal_id')->nullable()->constrained()->nullOnDelete();
            $table->string('customer_name', 120)->nullable();
            $table->string('event_name', 120)->nullable();
            $table->date('event_date')->nullable();
            $table->json('lines');
            $table->decimal('total_amount', 12, 2);
            $table->string('inclusions', 1000)->nullable();
            $table->string('note', 500)->nullable();
            $table->date('valid_until')->nullable();
            $table->timestamps();

            $table->index(['supplier_id', 'updated_at']);
            $table->index('updated_at');
        });

        Schema::table('supplier_subscriptions', function (Blueprint $table) {
            // Set only on a free trial: whose it is. Unique, so one owner gets one trial over all their businesses.
            $table->foreignId('trial_user_id')->nullable()->unique()->constrained('users')->nullOnDelete();
            $table->unsignedTinyInteger('trial_reminders')->default(0);
        });

        Schema::table('suppliers', function (Blueprint $table) {
            $table->timestamp('pro_window_shown_at')->nullable();
        });

        if (DB::table('subscription_features')->doesntExist()) {
            return; // A fresh database gets the features from the seeder.
        }
        $now = ['created_at' => now(), 'updated_at' => now()];
        foreach (self::FEATURES as $key => [$name, $order]) {
            DB::table('subscription_features')->insertOrIgnore(['feature_key' => $key, 'name' => $name, 'value_type' => 'boolean', 'sort_order' => $order, ...$now]);
            $feature = DB::table('subscription_features')->where('feature_key', $key)->value('id');
            foreach (DB::table('subscription_plans')->pluck('code', 'id') as $plan => $code) {
                // The retired Premium had everything Pro has, so it gets the new tools too.
                DB::table('subscription_limits')->insertOrIgnore(['subscription_plan_id' => $plan, 'subscription_feature_id' => $feature, 'value' => in_array($code, ['pro', 'premium'], true) ? 'true' : 'false', ...$now]);
            }
        }
    }

    public function down(): void
    {
        $features = DB::table('subscription_features')->whereIn('feature_key', array_keys(self::FEATURES))->pluck('id');
        DB::table('subscription_limits')->whereIn('subscription_feature_id', $features)->delete();
        DB::table('subscription_features')->whereIn('id', $features)->delete();
        Schema::table('suppliers', fn (Blueprint $table) => $table->dropColumn('pro_window_shown_at'));
        Schema::table('supplier_subscriptions', function (Blueprint $table) {
            $table->dropForeign(['trial_user_id']);
            $table->dropUnique(['trial_user_id']);
            $table->dropColumn(['trial_user_id', 'trial_reminders']);
        });
        Schema::dropIfExists('supplier_quotations');
        Schema::dropIfExists('supplier_saved_replies');
    }
};
