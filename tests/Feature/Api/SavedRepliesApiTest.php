<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierMemberRole;
use App\Http\Controllers\Api\Supplier\SavedReplyController;
use App\Models\SavedReply;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionLimit;
use App\Models\SubscriptionPlan;
use App\Models\SupplierSubscription;
use App\Models\User;
use App\Services\Billing\SubscriptionService;
use App\Services\Entitlements\EntitlementService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\Concerns\BillingFixtures;
use Tests\TestCase;

/** WP-4.8: the two new plan features, and saved replies. */
class SavedRepliesApiTest extends TestCase
{
    use BillingFixtures, RefreshDatabase;

    private const REPLY = ['title' => 'Price list', 'body' => 'Hi {name}, our packages start at ₱18,000.'];

    private function pro(int $days = 30): SupplierSubscription
    {
        return app(SubscriptionService::class)->grant($this->supplier, SubscriptionPlan::where('code', 'pro')->sole(), $this->admin, $days, 'Launch partner');
    }

    private function editor(): User
    {
        $editor = User::factory()->create();
        $editor->assignRole('supplier');
        $this->supplier->members()->attach($editor, ['role' => SupplierMemberRole::Editor, 'accepted_at' => now()]);

        return $editor;
    }

    public function test_pro_has_the_new_tools_and_free_does_not(): void
    {
        foreach (['replies.saved', 'quotations.branded'] as $key) {
            $this->assertFalse((new EntitlementService)->allows($this->supplier, $key));
        }
        $this->pro();
        foreach (['replies.saved', 'quotations.branded'] as $key) {
            $this->assertTrue((new EntitlementService)->allows($this->supplier, $key));
        }
        $plans = collect($this->actingAs($this->owner)->getJson($this->url('billing'))->assertOk()->json('data.plans'))->keyBy('code');
        $this->assertSame([false, false], [$plans['free']['limits']['saved_replies'], $plans['free']['limits']['quotations']]);
        $this->assertSame([true, true], [$plans['pro']['limits']['saved_replies'], $plans['pro']['limits']['quotations']]);
    }

    public function test_the_migration_gives_every_existing_plan_a_value(): void
    {
        $this->secondPlan();
        $this->secondPlan('other');
        $features = SubscriptionFeature::whereIn('feature_key', ['replies.saved', 'quotations.branded'])->pluck('id');
        SubscriptionLimit::whereIn('subscription_feature_id', $features)->delete();
        SubscriptionFeature::whereKey($features)->delete();
        $migration = require database_path('migrations/2026_12_28_100000_add_pro_tools_and_trial.php');
        $migration->down();
        $this->assertFalse(Schema::hasColumn('supplier_subscriptions', 'trial_user_id'));

        $migration->up();

        foreach (['replies.saved', 'quotations.branded'] as $key) {
            $values = DB::table('subscription_limits')->join('subscription_plans', 'subscription_plans.id', '=', 'subscription_plan_id')
                ->where('subscription_feature_id', SubscriptionFeature::where('feature_key', $key)->value('id'))->pluck('value', 'code')->all();
            $this->assertEquals(['free' => 'false', 'pro' => 'true', 'premium' => 'true', 'other' => 'false'], $values);
        }
    }

    public function test_everyone_who_can_edit_shares_the_replies(): void
    {
        $this->pro();
        $id = $this->actingAs($this->editor())->postJson($this->url('replies'), self::REPLY)->assertCreated()->json('data.id');
        $this->actingAs($this->owner)->getJson($this->url('replies'))->assertOk()
            ->assertExactJson(['data' => [['id' => $id, ...self::REPLY]], 'meta' => ['can_use' => true, 'max' => 30]]);
        $this->patchJson($this->url("replies/{$id}"), ['title' => 'Prices', 'body' => 'New text'])->assertOk()->assertJsonPath('data.title', 'Prices');
        $this->patchJson($this->url("replies/{$id}"), ['title' => '', 'body' => str_repeat('a', 1001)])->assertUnprocessable()->assertJsonValidationErrors(['title', 'body'], 'error.details');

        $stranger = $this->memberOf($this->publicSupplier());
        $stranger->assignRole('supplier');
        $this->actingAs($stranger)->getJson($this->url('replies'))->assertNotFound();
        $this->postJson($this->url('replies'), self::REPLY)->assertNotFound();
        // A reply is reached only through its own business.
        $other = $stranger->suppliers()->first()->ulid;
        $this->deleteJson("/api/v1/supplier/businesses/{$other}/replies/{$id}")->assertNotFound();
        $this->assertSame(1, SavedReply::count());
    }

    public function test_replies_stay_when_pro_ends_and_work_again_when_it_returns(): void
    {
        $this->pro();
        $this->actingAs($this->owner);
        $ids = [$this->postJson($this->url('replies'), self::REPLY)->json('data.id'), $this->postJson($this->url('replies'), ['title' => 'Thanks', 'body' => 'Thank you!'])->json('data.id')];
        $this->travel(31)->days();
        app(SubscriptionService::class)->advance();

        $this->getJson($this->url('replies'))->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.can_use', false);
        $this->postJson($this->url('replies'), self::REPLY)->assertForbidden()->assertJsonPath('error.code', 'PREMIUM_REQUIRED');
        $this->patchJson($this->url("replies/{$ids[0]}"), self::REPLY)->assertForbidden();
        $this->deleteJson($this->url("replies/{$ids[1]}"))->assertNoContent();

        $this->pro();
        $this->patchJson($this->url("replies/{$ids[0]}"), self::REPLY)->assertOk();
    }

    public function test_an_editor_over_the_team_size_cannot_change_replies(): void
    {
        $this->pro();
        $this->supplier->savedReplies()->create(self::REPLY);
        SubscriptionLimit::whereRelation('feature', 'feature_key', 'team.max_members')->update(['value' => '1']);
        app(EntitlementService::class)->flush();
        $this->actingAs($this->editor())->getJson($this->url('replies'))->assertOk()->assertJsonCount(1, 'data');
        $this->postJson($this->url('replies'), self::REPLY)->assertForbidden();
    }

    public function test_the_31st_reply_is_refused(): void
    {
        $this->pro();
        for ($i = 0; $i < SavedReplyController::MAX_REPLIES; $i++) {
            $this->supplier->savedReplies()->create(['title' => "Reply {$i}", 'body' => 'Text']);
        }
        $this->actingAs($this->owner)->postJson($this->url('replies'), self::REPLY)->assertConflict()->assertJsonPath('error.code', 'REPLY_LIMIT_REACHED');
    }
}
