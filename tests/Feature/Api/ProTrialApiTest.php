<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Models\AuditLog;
use App\Models\ConsentText;
use App\Models\Notification;
use App\Models\PlatformSetting;
use App\Models\SubscriptionPlan;
use App\Models\SupplierInquiry;
use App\Models\SupplierSubscription;
use App\Models\User;
use App\Services\Billing\SubscriptionService;
use App\Services\Entitlements\EntitlementService;
use Database\Seeders\ConsentTextSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BillingFixtures;
use Tests\TestCase;

/** WP-4.8: the free trial of Pro, and when the window about Pro may open by itself. */
class ProTrialApiTest extends TestCase
{
    use BillingFixtures, RefreshDatabase;

    private function plan(): string
    {
        return (new EntitlementService)->planFor($this->supplier->refresh())->code;
    }

    private function advance(): void
    {
        app(SubscriptionService::class)->advance();
    }

    /** @return list<string> */
    private function notices(): array
    {
        return Notification::query()->where('notifiable_id', $this->owner->id)->orderBy('created_at')->get()->map(fn ($n) => $n->data['title'])->all();
    }

    public function test_a_published_business_on_free_gets_14_days_of_pro(): void
    {
        $this->travelTo('2029-03-01 08:00');
        $this->actingAs($this->owner)->getJson($this->url('billing'))->assertJsonPath('data.trial_offer', ['plan' => 'Pro', 'days' => 14]);
        $this->postJson($this->url('billing/trial'))->assertCreated()->assertJsonPath('data.trial', true)->assertJsonPath('data.plan.code', 'pro')
            ->assertJsonPath('data.current_period_end', '2029-03-15T08:00:00+00:00');
        $this->assertSame('pro', $this->plan());
        $this->assertSame($this->owner->id, AuditLog::where('action', 'subscription.trial_started')->sole()->actor_user_id);
        $this->getJson($this->url('billing'))->assertJsonPath('data.trial_offer', null)->assertJsonPath('data.current.trial', true);
    }

    public function test_once_per_business_and_once_per_owner(): void
    {
        $this->actingAs($this->owner)->postJson($this->url('billing/trial'))->assertCreated();
        $this->postJson($this->url('billing/trial'))->assertConflict()->assertJsonPath('error.code', 'TRIAL_USED');
        $this->travel(15)->days();
        $this->advance();
        $this->postJson($this->url('billing/trial'))->assertConflict()->assertJsonPath('error.code', 'TRIAL_USED');

        // Another business of the same owner.
        $first = $this->supplier;
        $this->supplier = $this->publicSupplier();
        $this->supplier->members()->attach($this->owner, ['role' => SupplierMemberRole::Owner, 'accepted_at' => now()]);
        $this->postJson($this->url('billing/trial'))->assertConflict()->assertJsonPath('error.code', 'TRIAL_USED');
        $this->getJson($this->url('billing'))->assertJsonPath('data.trial_offer', null);

        // The first business, passed on to a new owner.
        $this->supplier = $first;
        $new = $this->memberOf($first);
        $new->assignRole('supplier');
        $this->actingAs($new)->postJson($this->url('billing/trial'))->assertConflict()->assertJsonPath('error.code', 'TRIAL_USED');
        $this->assertSame(1, SupplierSubscription::count());
    }

    public function test_the_database_stops_a_second_trial_of_the_same_owner(): void
    {
        // Two businesses at the same moment: the other request finished between our check and our insert.
        $other = $this->publicSupplier();
        SupplierSubscription::creating(function (SupplierSubscription $trial) use ($other): void {
            if ($trial->supplier_id !== $other->id) {
                SupplierSubscription::withoutEvents(fn () => $trial->replicate()->forceFill(['ulid' => (string) str()->ulid(), 'supplier_id' => $other->id])->save());
            }
        });
        $this->actingAs($this->owner)->postJson($this->url('billing/trial'))->assertConflict()->assertJsonPath('error.code', 'TRIAL_USED');
    }

    public function test_no_trial_for_drafts_suspended_editors_or_while_pro_is_not_offered(): void
    {
        $editor = User::factory()->create();
        $editor->assignRole('supplier');
        $this->supplier->members()->attach($editor, ['role' => SupplierMemberRole::Editor, 'accepted_at' => now()]);
        $this->actingAs($editor)->postJson($this->url('billing/trial'))->assertForbidden();
        $this->getJson($this->url('billing'))->assertJsonPath('data.trial_offer', null);

        $this->actingAs($this->owner);
        $refused = function (): void {
            $this->getJson($this->url('billing'))->assertOk()->assertJsonPath('data.trial_offer', null);
            $this->postJson($this->url('billing/trial'))->assertConflict()->assertJsonPath('error.code', 'TRIAL_NOT_AVAILABLE');
        };
        foreach ([SupplierStatus::Draft, SupplierStatus::Unpublished, SupplierStatus::Suspended] as $status) {
            $this->supplier->forceFill(['status' => $status])->save();
            $refused();
        }
        $this->supplier->forceFill(['status' => SupplierStatus::Published])->save();
        SubscriptionPlan::where('code', 'pro')->update(['is_public' => false]);
        $refused();
        SubscriptionPlan::where('code', 'pro')->update(['is_public' => true]);
        PlatformSetting::where('setting_key', SubscriptionService::INSTRUCTIONS_KEY)->update(['value' => json_encode('')]);
        $refused();
    }

    public function test_it_ends_on_free_without_grace_and_keeps_everything(): void
    {
        $this->actingAs($this->owner)->postJson($this->url('billing/trial'))->assertCreated();
        $this->supplier->savedReplies()->create(['title' => 'Hi', 'body' => 'Hello']);
        $this->postJson($this->url('quotations'), ['lines' => [['description' => 'Coverage', 'quantity' => '1', 'unit_price' => '100']]])->assertCreated();
        for ($i = 0; $i < 13; $i++) {
            $this->publicPhoto($this->supplier);
        }
        $this->travel(14)->days();
        $this->assertSame('free', $this->plan()); // on time, also before the hourly job
        $this->advance();
        $trial = SupplierSubscription::sole();
        $this->assertSame(['expired', null], [$trial->status->value, $trial->grace_ends_at]);
        $this->assertSame([13, 1], [$this->supplier->portfolioItems()->count(), $this->supplier->savedReplies()->count()]);
        $this->assertSame([1, 1], [$this->supplier->portfolioItems()->where('visibility', 'hidden_by_plan')->count(), $this->supplier->quotations()->count()]);
        $this->assertContains('Your free trial ended', $this->notices());
    }

    public function test_the_supplier_is_told_3_days_before_and_on_the_last_day(): void
    {
        $this->travelTo('2029-03-01 08:00');
        $this->actingAs($this->owner)->postJson($this->url('billing/trial'))->assertCreated();
        $this->travelTo('2029-03-12 07:00');
        $this->advance();
        $this->assertSame([], $this->notices());
        foreach (['2029-03-12 08:00', '2029-03-12 09:00', '2029-03-13 09:00'] as $at) {
            $this->travelTo($at);
            $this->advance();
        }
        $this->assertSame(['Your free trial of Pro ends in 3 days'], $this->notices());
        foreach (['2029-03-14 08:00', '2029-03-14 09:00', '2029-03-15 07:00'] as $at) {
            $this->travelTo($at);
            $this->advance();
        }
        $this->assertSame(['Your free trial of Pro ends in 3 days', 'Your free trial of Pro ends soon'], $this->notices());
    }

    public function test_after_a_missed_run_only_the_last_notice_is_sent(): void
    {
        $this->actingAs($this->owner)->postJson($this->url('billing/trial'))->assertCreated();
        $this->travel(13)->days();
        $this->travel(2)->hours();
        $this->advance();
        $this->advance();
        $this->assertSame(['Your free trial of Pro ends soon'], $this->notices());
    }

    public function test_paying_during_the_trial_loses_no_days(): void
    {
        $this->travelTo('2029-03-01 08:00');
        $this->actingAs($this->owner)->postJson($this->url('billing/trial'))->assertCreated();
        $this->travelTo('2029-03-05 08:00');
        $this->confirmed('pro');
        $current = SubscriptionService::current($this->supplier);
        $this->assertSame('2029-04-15 08:00:00', $current->current_period_end->toDateTimeString());
        $this->assertSame([false, '399.00'], [$current->isTrial(), $current->price_amount]);
        $this->travelTo('2029-03-14 09:00');
        $this->advance();
        $this->assertNotContains('Your free trial of Pro ends soon', $this->notices());
    }

    public function test_a_payment_nobody_checked_does_not_make_the_trial_longer(): void
    {
        $this->actingAs($this->owner)->postJson($this->url('billing/trial'))->assertCreated();
        $this->checkout('pro')->assertCreated();
        $this->travel(14)->days();
        $this->advance();
        $this->assertSame('free', $this->plan());
    }

    public function test_an_admin_can_extend_a_trial(): void
    {
        $this->travelTo('2029-03-01 08:00');
        $this->actingAs($this->owner)->postJson($this->url('billing/trial'))->assertCreated();
        $this->travelTo('2029-03-14 09:00');
        $this->advance();
        app(SubscriptionService::class)->extend(SupplierSubscription::sole(), $this->admin, 7, 'They were away');
        $this->travelTo('2029-03-20 09:00');
        $this->advance();
        $this->assertSame(['Your free trial of Pro ends soon', 'Your free trial of Pro ends in 3 days'], $this->notices());
    }

    public function test_when_the_window_about_pro_may_open_by_itself(): void
    {
        $shown = fn () => $this->actingAs($this->owner)->getJson($this->url('billing'))->assertOk()->json('data.pro_window');
        $this->assertFalse($shown()); // no inquiry yet
        $this->seed(ConsentTextSeeder::class);
        SupplierInquiry::query()->forceCreate(['supplier_id' => $this->supplier->id, 'contact_name' => 'Test Customer', 'contact_email' => 'customer@example.test', 'message' => 'Hello', 'status' => 'new', 'consent_given_at' => now(), 'consent_text_id' => ConsentText::query()->first()->id]);
        $this->assertTrue($shown());

        $editor = User::factory()->create();
        $editor->assignRole('supplier');
        $this->supplier->members()->attach($editor, ['role' => SupplierMemberRole::Editor, 'accepted_at' => now()]);
        $this->actingAs($editor)->getJson($this->url('billing'))->assertJsonPath('data.pro_window', false);
        $this->postJson($this->url('billing/pro-window'))->assertForbidden();

        $this->supplier->forceFill(['status' => SupplierStatus::Unpublished])->save();
        $this->assertFalse($shown());
        $this->supplier->forceFill(['status' => SupplierStatus::Published])->save();
        SubscriptionPlan::where('code', 'pro')->update(['is_public' => false]);
        $this->assertFalse($shown());
        SubscriptionPlan::where('code', 'pro')->update(['is_public' => true]);

        $this->postJson($this->url('billing/pro-window'))->assertNoContent();
        $first = $this->supplier->refresh()->pro_window_shown_at;
        $this->assertFalse($shown());
        $this->travel(1)->hours();
        $this->postJson($this->url('billing/pro-window'))->assertNoContent();
        $this->assertEquals($first, $this->supplier->refresh()->pro_window_shown_at);
    }
}
