<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Models\AuditLog;
use App\Models\Location;
use App\Models\PaymentTransaction;
use App\Models\PlatformSetting;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierService;
use App\Models\SupplierSubscription;
use App\Models\User;
use App\Services\Billing\SubscriptionService;
use App\Services\Entitlements\EntitlementService;
use App\Services\Suppliers\PortfolioService;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** WP-4.1 / WP-4.2: plans, manual payments, renewal, grace, downgrade (MASTER_BLUEPRINT §10.4). */
class BillingApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private Supplier $supplier;

    private User $owner;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
        SubscriptionPlan::whereIn('code', ['pro', 'premium'])->update(['is_public' => true]);
        PlatformSetting::forceCreate(['setting_key' => SubscriptionService::INSTRUCTIONS_KEY, 'value' => 'GCash 0900 000 0000 (test)', 'value_type' => 'string']);
        $this->supplier = $this->publicSupplier();
        $this->owner = $this->memberOf($this->supplier);
        $this->owner->assignRole('supplier');
        $this->admin = User::factory()->withTwoFactor()->create();
        $this->admin->assignRole('super_admin');
    }

    /** Integrity audit O-07, BR-237. */
    public function test_a_plain_admin_checks_payments_but_only_a_super_admin_changes_plans_gives_them_or_refunds(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $paid = $this->confirmed('pro');
        $subscription = SupplierSubscription::sole()->ulid;
        $why = ['reason' => 'Asked by a friend'];
        foreach ([
            ['GET', 'plans', []],
            ['PATCH', 'plans/premium', ['price_monthly' => 1]],
            ['PATCH', 'billing-settings', ['payment_instructions' => 'GCash 0999 999 9999 (test)']],
            ['POST', "payments/{$paid}/refund", $why + ['amount' => '50', 'idempotency_key' => 'refund-key-plain-1']],
            ['POST', "subscriptions/{$subscription}/extend", $why + ['days' => 30]],
            ['POST', "subscriptions/{$subscription}/change", $why + ['plan_code' => 'premium']],
            ['POST', "subscriptions/{$subscription}/end", $why],
            ['POST', 'subscriptions/grant', $why + ['supplier' => $this->publicSupplier()->slug, 'plan_code' => 'premium', 'days' => 30]],
        ] as [$method, $path, $body]) {
            $this->assertSame(403, $this->actingAs($admin)->json($method, "/api/v1/admin/{$path}", $body)->status(), "{$method} {$path}");
        }
        $this->assertSame('399.00', SubscriptionPlan::where('code', 'premium')->value('price_monthly'));
        $this->assertSame('GCash 0900 000 0000 (test)', SubscriptionService::paymentInstructions());

        $this->actingAs($admin)->getJson('/api/v1/admin/subscriptions')->assertOk();
        $waiting = $this->checkout('premium')->assertCreated()->json('data.id');
        $this->actingAs($admin)->getJson('/api/v1/admin/payments')->assertOk()->assertJsonPath('data.0.id', $waiting);
        $this->actingAs($admin)->postJson("/api/v1/admin/payments/{$waiting}/reject", ['reason' => 'No such reference'])->assertOk();
        $again = $this->checkout('premium', ['payer_reference' => 'GC-99999', 'idempotency_key' => 'plain-admin-key-0002'])->assertCreated()->json('data.id');
        $this->actingAs($admin)->postJson("/api/v1/admin/payments/{$again}/confirm")->assertOk()->assertJsonPath('data.status', 'confirmed');
    }

    public function test_the_migration_takes_the_plan_editor_from_admins_on_a_seeded_install(): void
    {
        [$admin, $super] = [Role::findByName('admin', 'web'), Role::findByName('super_admin', 'web')];
        $admin->givePermissionTo('plans.manage');
        $super->revokePermissionTo('payments.adjust');
        $migration = require database_path('migrations/2026_12_24_730000_move_plan_and_refund_permissions_to_super_admin.php');

        $migration->up();
        $this->assertFalse($admin->fresh()->hasPermissionTo('plans.manage'));
        $this->assertTrue($admin->fresh()->hasPermissionTo('payments.manage'));
        $this->assertTrue($super->fresh()->hasAllPermissions('plans.manage', 'payments.adjust'));
        $migration->down();
        $this->assertTrue($admin->fresh()->hasPermissionTo('plans.manage'));
    }

    public function test_checkout_needs_instructions_an_offered_plan_and_the_owner_and_is_idempotent(): void
    {
        PlatformSetting::where('setting_key', SubscriptionService::INSTRUCTIONS_KEY)->update(['value' => json_encode('')]);
        $this->checkout('premium')->assertUnprocessable()->assertJsonValidationErrors('plan_code', 'error.details');
        PlatformSetting::where('setting_key', SubscriptionService::INSTRUCTIONS_KEY)->update(['value' => json_encode('GCash 0900 000 0000 (test)')]);

        SubscriptionPlan::where('code', 'pro')->update(['is_public' => false]);
        $this->checkout('pro')->assertUnprocessable()->assertJsonValidationErrors('plan_code', 'error.details');
        $this->checkout('free')->assertUnprocessable();
        SubscriptionPlan::where('code', 'premium')->update(['price_annual' => null]); // no annual price, no annual checkout
        $this->checkout('premium', ['billing_interval' => 'annual'])->assertUnprocessable()->assertJsonValidationErrors('billing_interval', 'error.details');

        $staff = User::factory()->create();
        $staff->assignRole('supplier');
        $this->supplier->members()->attach($staff->id, ['role' => SupplierMemberRole::Staff->value, 'accepted_at' => now()]);
        $this->actingAs($staff)->postJson($this->url('billing/checkout'), $this->body('premium'))->assertForbidden();
        $this->actingAs($staff)->getJson($this->url('billing'))->assertOk()->assertJsonPath('data.can_manage', false);

        $key = (string) Str::uuid();
        $first = $this->checkout('premium', ['idempotency_key' => $key])->assertCreated()
            ->assertJsonPath('data.amount', '399.00')->assertJsonPath('data.status', 'pending');
        $this->checkout('premium', ['idempotency_key' => $key])->assertOk()->assertJsonPath('data.id', $first->json('data.id'));
        $this->checkout('premium')->assertStatus(409)->assertJsonPath('error.code', 'PAYMENT_PENDING');
        $this->assertSame(1, SubscriptionPayment::count());

        // Still Free until an admin confirms.
        $this->actingAs($this->owner)->getJson($this->url('entitlements'))->assertJsonPath('data.plan.code', 'free');
        $this->actingAs($this->owner)->getJson($this->url('billing'))->assertOk()
            ->assertJsonPath('data.pending_payment.id', $first->json('data.id'))->assertJsonPath('data.current', null)
            ->assertJsonPath('data.payment_instructions', 'GCash 0900 000 0000 (test)')->assertJsonPath('data.can_manage', true);

        // The owner can withdraw it and send another.
        $this->actingAs($this->owner)->postJson($this->url("billing/payments/{$first->json('data.id')}/withdraw"))->assertOk()->assertJsonPath('data.status', 'void');
        $this->checkout('premium')->assertCreated();
    }

    public function test_confirming_activates_the_plan_once_and_writes_one_ledger_row(): void
    {
        $payment = $this->checkout('premium')->json('data.id');

        $this->actingAs($this->admin)->postJson('/api/v1/admin/payments?status=pending')->assertStatus(405);
        $this->actingAs($this->admin)->getJson('/api/v1/admin/payments')->assertOk()->assertJsonPath('data.0.id', $payment)
            ->assertJsonPath('data.0.supplier.slug', $this->supplier->slug)->assertJsonPath('data.0.payer_reference', 'REF-123456');
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$payment}/confirm", ['note' => 'Seen in GCash'])->assertOk()->assertJsonPath('data.status', 'confirmed');
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$payment}/confirm")->assertOk();

        $this->assertSame(1, PaymentTransaction::count());
        $subscription = SupplierSubscription::sole();
        $this->assertSame('active', $subscription->status->value);
        $this->assertTrue($subscription->current_period_end->between(now()->addMonth()->subMinute(), now()->addMonth()->addMinute()));
        $this->actingAs($this->owner)->getJson($this->url('entitlements'))->assertJsonPath('data.plan.code', 'premium')
            ->assertJsonPath('data.limits.portfolio_photos.max', 60)->assertJsonPath('data.limits.service_areas.max', null);
        $this->actingAs($this->owner)->getJson($this->url('stats').'?days=365')->assertOk();
        $this->assertSame('payment_confirmed', $this->owner->notifications()->sole()->data['type']);
        $this->assertSame('Seen in GCash', AuditLog::where('action', 'payment.confirmed')->sole()->reason);
        $this->actingAs($this->admin)->getJson('/api/v1/admin/payments?status=confirmed')->assertJsonPath('data.0.notes', 'Seen in GCash');
        $this->assertStringNotContainsString('Seen in GCash', $this->actingAs($this->owner)->getJson($this->url('team/activity'))->assertOk()->getContent());
        // Admin notes never reach the supplier.
        $this->actingAs($this->owner)->getJson($this->url('billing'))->assertJsonMissingPath('data.payments.0.notes');
    }

    public function test_the_admin_list_shows_other_payments_with_the_same_reference_and_the_supplier_never_does(): void
    {
        $first = $this->confirmed('pro');
        $second = $this->checkout('pro', ['payer_reference' => ' ref-123456 '])->assertCreated()->json('data.id');
        $other = $this->publicSupplier(attributes: ['name' => 'Second Studio']);
        $pay = fn (array $body) => app(SubscriptionService::class)->checkout($other, $this->owner, $this->body('pro', $body))[0];
        $bank = $pay(['method' => 'bank_transfer_manual']); // the same number at a bank is another payment
        app(SubscriptionService::class)->withdraw($other, $bank, $this->owner);
        $third = $pay([]);

        $rows = collect($this->actingAs($this->admin)->getJson('/api/v1/admin/payments?status=all')->assertOk()->json('data'))->keyBy('id');
        $this->assertSame([[$this->supplier->name, 'confirmed'], [$this->supplier->name, 'pending']],
            array_map(fn (array $row) => [$row['supplier'], $row['status']], $rows[$third->ulid]['same_reference']));
        $this->assertSame([[$this->supplier->name, 'confirmed'], ['Second Studio', 'pending']],
            array_map(fn (array $row) => [$row['supplier'], $row['status']], $rows[$second]['same_reference']));
        $this->assertCount(2, $rows[$first]['same_reference']);
        $this->assertNotEmpty($rows[$first]['same_reference'][0]['created_at']);
        $this->assertSame([], $rows[$bank->ulid]['same_reference']);
        // Only a warning: the admin can still confirm.
        $this->postJson("/api/v1/admin/payments/{$third->ulid}/confirm")->assertOk();

        $this->assertStringNotContainsString('same_reference', $this->actingAs($this->owner)->getJson($this->url('billing'))->assertOk()->getContent());
    }

    public function test_admin_searches_payments_by_reference_or_business(): void
    {
        $payment = $this->checkout('pro', ['payer_reference' => 'GC-777'])->json('data.id');
        $other = $this->publicSupplier(attributes: ['name' => 'Second Studio']);
        app(SubscriptionService::class)->checkout($other, $this->owner, $this->body('pro', ['payer_reference' => 'BDO-1']));
        $ids = fn (string $q) => $this->actingAs($this->admin)->getJson('/api/v1/admin/payments?q='.urlencode($q))->assertOk()->json('data.*.supplier.name');

        $this->assertSame([$this->supplier->name], $ids('gc-777'));
        $this->assertSame(['Second Studio'], $ids('second'));
        $this->assertSame([], $ids('%'));
        $this->getJson('/api/v1/admin/payments?status=confirmed&q=gc-777')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/admin/payments?q=')->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('data.0.id', $payment);
    }

    public function test_me_lists_permissions_for_admins_only(): void
    {
        $this->assertContains('payments.manage', $this->actingAs($this->admin)->getJson('/api/v1/me')->assertOk()->json('data.permissions'));
        $this->actingAs($this->owner)->getJson('/api/v1/me')->assertOk()->assertJsonMissingPath('data.permissions');
    }

    public function test_rejecting_tells_the_supplier_why_and_keeps_them_on_free(): void
    {
        $payment = $this->checkout('pro')->json('data.id');
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$payment}/reject", ['reason' => 'No payment with this reference'])->assertOk();

        $this->actingAs($this->owner)->getJson($this->url('billing'))->assertJsonPath('data.payments.0.status', 'failed')
            ->assertJsonPath('data.payments.0.reject_reason', 'No payment with this reference')->assertJsonPath('data.pending_payment', null);
        $this->assertSame('cancelled', SupplierSubscription::sole()->status->value);
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$payment}/confirm")->assertStatus(409);
    }

    public function test_refunds_are_recorded_once_and_never_exceed_the_payment(): void
    {
        $payment = $this->confirmed('premium');
        $refund = fn (string $amount, string $key) => $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$payment}/refund", ['amount' => $amount, 'reason' => 'Supplier asked', 'idempotency_key' => $key]);

        $refund('100.00', 'refund-key-000001')->assertOk()->assertJsonPath('data.status', 'partially_refunded')->assertJsonPath('data.refunded_amount', '100.00');
        $refund('100.00', 'refund-key-000001')->assertOk()->assertJsonPath('data.refunded_amount', '100.00');
        $refund('300.00', 'refund-key-000002')->assertUnprocessable();
        $refund('299.00', 'refund-key-000003')->assertOk()->assertJsonPath('data.status', 'refunded');
        $this->assertSame(['charge' => 1, 'refund' => 2], PaymentTransaction::query()->get()->countBy(fn ($t) => $t->transaction_type->value)->all());
        $this->assertSame(['foreventsPh recorded a refund of ₱299. A refund does not end your plan by itself. Reason: Supplier asked', 'foreventsPh recorded a refund of ₱100. A refund does not end your plan by itself. Reason: Supplier asked'],
            $this->owner->notifications()->get()->where('data.type', 'payment_refunded')->pluck('data.body')->sortDesc()->values()->all());
        // A refund does not end the plan by itself.
        $this->assertSame('active', SupplierSubscription::sole()->status->value);
    }

    public function test_renewal_extends_from_the_period_end(): void
    {
        $this->confirmed('pro');
        $end = SupplierSubscription::sole()->current_period_end;
        $this->travel(20)->days();
        $this->confirmed('pro');

        $this->assertSame(1, SupplierSubscription::count());
        $this->assertEquals($end->copy()->addMonthNoOverflow()->toDateString(), SupplierSubscription::sole()->current_period_end->toDateString());
    }

    public function test_grace_then_expiry_hides_photos_over_the_free_limit_and_an_upgrade_brings_them_back(): void
    {
        $this->confirmed('premium');
        $photos = collect(range(0, 14))->map(fn ($i) => $this->publicPhoto($this->supplier, ['sort_order' => $i]));
        $billing = app(SubscriptionService::class);

        $this->travelTo(SupplierSubscription::sole()->current_period_end->copy()->addMinute());
        $this->assertSame(1, $billing->advance());
        $subscription = SupplierSubscription::sole();
        $this->assertSame('past_due', $subscription->status->value);
        $this->assertSame(15, $this->visible()); // Grace keeps the plan.

        $this->travelTo($subscription->grace_ends_at->copy()->addMinute());
        $billing->advance();
        $this->assertSame('expired', SupplierSubscription::sole()->status->value);
        $this->assertSame(12, $this->visible());
        $this->assertSame($photos->slice(12)->pluck('id')->all(), $this->supplier->portfolioItems()->where('visibility', 'hidden_by_plan')->orderBy('sort_order')->pluck('id')->all());
        $this->assertSame(15, $this->supplier->portfolioItems()->count()); // Nothing deleted.

        $this->actingAs($this->admin)->postJson('/api/v1/admin/subscriptions/grant', ['supplier' => $this->supplier->slug, 'plan_code' => 'premium', 'days' => 30, 'reason' => 'Launch partner'])->assertCreated()
            ->assertJsonPath('data.granted', true)->assertJsonPath('data.cancel_at_period_end', false);
        $this->assertSame(15, $this->visible());
    }

    public function test_a_slot_freed_by_the_supplier_shows_the_next_hidden_photo_and_the_order_decides_which_show(): void
    {
        $this->confirmed('premium');
        $photos = collect(range(0, 13))->map(fn ($i) => $this->publicPhoto($this->supplier, ['sort_order' => $i]));
        app(SubscriptionService::class)->end(SupplierSubscription::sole(), $this->admin, 'Test');
        $hidden = fn () => $this->supplier->portfolioItems()->where('visibility', 'hidden_by_plan')->orderBy('sort_order')->pluck('id')->all();
        $this->assertSame($photos->slice(12)->pluck('id')->all(), $hidden());

        // The last photo moved to the front shows; the one it pushes over the limit does not.
        $order = $photos->pluck('ulid')->all();
        array_unshift($order, array_pop($order));
        $this->actingAs($this->owner)->patchJson($this->url('portfolio/reorder'), ['items' => $order])->assertSuccessful();
        $this->assertSame([$photos[11]->id, $photos[12]->id], $hidden());

        $this->actingAs($this->owner)->deleteJson($this->url("portfolio/{$photos[0]->ulid}"))->assertSuccessful();
        $this->assertSame([$photos[12]->id], $hidden());
        $this->actingAs($this->owner)->patchJson($this->url("portfolio/{$photos[1]->ulid}"), ['visibility' => 'hidden'])->assertOk()->assertJsonPath('data.visibility', 'hidden');
        $this->assertSame([], $hidden());
        $this->assertSame(12, $this->visible());
    }

    /** BR-062 for service areas (integrity audit O-04): hidden, not deleted, and back with the plan. */
    public function test_a_downgrade_hides_service_areas_over_the_limit_and_an_upgrade_brings_them_back(): void
    {
        $this->confirmed('premium');
        $towns = collect(['Ilog', 'Cauayan', 'Himamaylan', 'Sipalay'])->map(function (string $name, int $i) {
            $town = new Location;
            $town->forceFill(['name' => $name, 'slug' => Str::slug($name), 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '99300000'.$i])->save();
            $this->supplier->allServiceAreas()->attach($town->id);

            return $town;
        });
        // The base town was added last and still stays; the rest in the order they were added.
        $this->supplier->forceFill(['base_location_id' => $towns[3]->id])->save();
        $found = fn (string $slug): int => count($this->getJson("/api/v1/suppliers?location={$slug}")->assertOk()->json('data'));
        $this->assertSame(1, $found('cauayan'));

        $billing = app(SubscriptionService::class);
        $billing->end(SupplierSubscription::sole(), $this->admin, 'Test');

        $this->assertEqualsCanonicalizing(['kabankalan-city', 'ilog', 'sipalay'], $this->supplier->serviceAreas()->pluck('slug')->all());
        $this->assertSame(5, $this->supplier->allServiceAreas()->count()); // nothing deleted
        $this->assertSame([0, 0, 1], [$found('cauayan'), $found('himamaylan'), $found('sipalay')]);
        $public = $this->getJson("/api/v1/suppliers/{$this->supplier->slug}")->assertOk()->json('data.service_areas');
        $this->assertEqualsCanonicalizing(['kabankalan-city', 'ilog', 'sipalay'], array_column($public, 'slug'));

        // The supplier sees all five, with the hidden ones marked; unticking one brings the next back.
        $mine = $this->actingAs($this->owner)->getJson($this->url(''))->assertOk()->json('data.service_areas');
        $this->assertEqualsCanonicalizing(['cauayan', 'himamaylan'], array_column(array_filter($mine, fn ($a) => $a['hidden_by_plan']), 'slug'));
        $this->actingAs($this->owner)->putJson($this->url('service-areas'), ['service_areas' => ['kabankalan-city', 'cauayan', 'himamaylan', 'sipalay']])->assertOk();
        $this->assertEqualsCanonicalizing(['kabankalan-city', 'cauayan', 'sipalay'], $this->supplier->serviceAreas()->pluck('slug')->all());

        $billing->grant($this->supplier, SubscriptionPlan::where('code', 'premium')->sole(), $this->admin, 30, 'Test');
        $this->assertSame(4, $this->supplier->serviceAreas()->count());

        // An admin lowering the plan's own limit applies it too.
        $this->actingAs($this->admin)->patchJson('/api/v1/admin/plans/premium', ['limits' => ['service_areas.max' => '1']])->assertOk();
        $this->assertSame(['sipalay'], $this->supplier->serviceAreas()->pluck('slug')->all());
    }

    public function test_a_paid_plan_lapses_after_grace_by_date_even_when_the_scheduler_did_not_run(): void
    {
        $this->confirmed('pro');
        $subscription = SupplierSubscription::sole();
        $plan = fn () => (new EntitlementService)->planFor($this->supplier)->code;

        $this->travelTo($subscription->current_period_end->copy()->addDays(SubscriptionService::graceDays())->subMinute());
        $this->assertSame('pro', $plan(), 'within grace the paid plan still applies');
        $this->travelTo($subscription->current_period_end->copy()->addDays(SubscriptionService::graceDays())->addMinute());
        $this->assertSame('free', $plan());
        $this->assertSame('active', SupplierSubscription::sole()->status->value, 'advance() did not run');

        $subscription->forceFill(['status' => 'past_due', 'grace_ends_at' => now()->addMinute()])->save();
        $this->assertSame('pro', $plan());
        $subscription->forceFill(['grace_ends_at' => now()->subMinute()])->save();
        $this->assertSame('free', $plan());
    }

    public function test_the_past_due_notice_asks_to_renew_only_a_plan_that_is_still_on_sale(): void
    {
        $this->confirmed('pro');
        $end = SupplierSubscription::sole()->current_period_end;
        $notice = fn () => $this->owner->notifications()->get()->firstWhere('data.type', 'subscription_past_due')->data;

        $this->travelTo($end->copy()->addMinute());
        app(SubscriptionService::class)->advance();
        $this->assertStringContainsString('Renew by '.$end->copy()->addDays(7)->timezone('Asia/Manila')->format('F j, Y'), $notice()['body']);

        $this->owner->notifications()->delete();
        SupplierSubscription::sole()->forceFill(['status' => 'active', 'grace_ends_at' => null])->save();
        SubscriptionPlan::query()->where('code', 'pro')->update(['is_public' => false]);
        app(SubscriptionService::class)->advance();
        $this->assertStringContainsString('no longer on sale', $notice()['body']);
        $this->assertStringNotContainsString('Renew', $notice()['title'].$notice()['body']);

        // Payments closed: neither renewing nor another plan is possible.
        $this->owner->notifications()->delete();
        SupplierSubscription::sole()->forceFill(['status' => 'active', 'grace_ends_at' => null])->save();
        SubscriptionPlan::query()->where('code', 'pro')->update(['is_public' => true]);
        PlatformSetting::query()->where('setting_key', SubscriptionService::INSTRUCTIONS_KEY)->delete();
        app(SubscriptionService::class)->advance();
        $this->assertStringContainsString('Payments are not open', $notice()['body']);
        $this->assertStringNotContainsString('Renew', $notice()['title'].$notice()['body']);
    }

    public function test_cancelling_ends_at_the_period_end_without_grace(): void
    {
        $this->confirmed('pro');
        $this->actingAs($this->owner)->postJson($this->url('billing/cancel'))->assertOk()->assertJsonPath('data.cancel_at_period_end', true);
        $this->travelTo(SupplierSubscription::sole()->current_period_end->copy()->addMinute());
        app(SubscriptionService::class)->advance();

        $this->assertSame('cancelled', SupplierSubscription::sole()->status->value);
        $this->actingAs($this->owner)->getJson($this->url('entitlements'))->assertJsonPath('data.plan.code', 'free');
        $this->actingAs($this->owner)->getJson($this->url('stats').'?days=90')->assertUnprocessable();
    }

    public function test_team_activity_names_who_cancelled_or_kept_the_plan(): void
    {
        $this->confirmed('pro');
        $this->actingAs($this->owner)->postJson($this->url('billing/cancel'))->assertOk();
        $this->postJson($this->url('billing/resume'))->assertOk();

        $actors = array_column($this->getJson($this->url('team/activity'))->assertOk()->json('data'), 'actor', 'action');
        $this->assertSame($this->owner->name, $actors['subscription.cancel_requested']);
        $this->assertSame($this->owner->name, $actors['subscription.resumed']);
        $this->assertSame('foreventsPh', $actors['payment.confirmed']);
    }

    public function test_admin_extends_and_ends_a_subscription(): void
    {
        $this->confirmed('pro');
        $subscription = SupplierSubscription::sole();
        $end = $subscription->current_period_end;
        $this->actingAs($this->admin)->postJson("/api/v1/admin/subscriptions/{$subscription->ulid}/extend", ['days' => 10, 'reason' => 'Site outage'])->assertOk();
        $this->assertSame($end->copy()->addDays(10)->toDateString(), $subscription->fresh()->current_period_end->toDateString());
        $this->actingAs($this->admin)->getJson('/api/v1/admin/subscriptions')->assertOk()->assertJsonPath('data.0.supplier.slug', $this->supplier->slug);

        $this->actingAs($this->admin)->postJson("/api/v1/admin/subscriptions/{$subscription->ulid}/end", ['reason' => 'Chargeback'])->assertOk()->assertJsonPath('data.status', 'expired');
        $this->actingAs($this->admin)->postJson('/api/v1/admin/subscriptions/grant', ['supplier' => $this->supplier->slug, 'plan_code' => 'free', 'days' => 5, 'reason' => 'Wrong plan'])->assertUnprocessable();
    }

    public function test_admin_changes_a_plan_at_once_and_keeps_the_end_date_and_the_paid_history(): void
    {
        $this->confirmed('pro');
        $old = SupplierSubscription::sole();
        $url = "/api/v1/admin/subscriptions/{$old->ulid}/change";
        $body = ['plan_code' => 'premium', 'reason' => 'Free upgrade'];
        $this->actingAs($this->owner)->postJson($url, $body)->assertForbidden();
        foreach (['pro', 'free'] as $code) {
            $this->actingAs($this->admin)->postJson($url, ['plan_code' => $code] + $body)->assertUnprocessable();
        }

        $this->actingAs($this->admin)->postJson($url, $body)->assertCreated()
            ->assertJsonPath('data.plan.code', 'premium')->assertJsonPath('data.status', 'active')
            // It was a paid plan, so it stays one: renewable at the new plan's price.
            ->assertJsonPath('data.granted', false)->assertJsonPath('data.price_amount', '399.00')->assertJsonPath('data.billing_interval', 'monthly')
            ->assertJsonPath('data.current_period_end', $old->current_period_end->toIso8601String());
        $this->actingAs($this->owner)->getJson($this->url('entitlements'))->assertJsonPath('data.plan.code', 'premium');
        $this->assertSame('cancelled', $old->fresh()->status->value);
        $this->assertSame('pro', $old->payments()->sole()->subscription->plan->code);
        $this->assertDatabaseHas('audit_logs', ['action' => 'subscription.replaced', 'reason' => 'Free upgrade']);

        $this->actingAs($this->admin)->postJson($url, $body)->assertConflict()->assertJsonPath('error.code', 'SUBSCRIPTION_NOT_CURRENT');

        // The period ends with grace, and a payment extends it instead of starting over.
        $new = SupplierSubscription::query()->current()->sole();
        $this->travelTo($new->current_period_end->copy()->addMinute());
        app(SubscriptionService::class)->advance();
        $this->assertSame('past_due', $new->fresh()->status->value);
        $this->confirmed('premium');
        $this->assertSame($new->current_period_end->copy()->addMonthNoOverflow()->toDateString(), $new->fresh()->current_period_end->toDateString());
    }

    public function test_changing_a_given_plan_keeps_it_a_given_plan(): void
    {
        $given = app(SubscriptionService::class)->grant($this->supplier, SubscriptionPlan::where('code', 'pro')->sole(), $this->admin, 30, 'Launch partner');
        $this->actingAs($this->admin)->postJson("/api/v1/admin/subscriptions/{$given->ulid}/change", ['plan_code' => 'premium', 'reason' => 'Free upgrade'])
            ->assertCreated()->assertJsonPath('data.granted', true)->assertJsonPath('data.price_amount', '0.00');
    }

    public function test_a_payment_sent_before_the_plan_lapses_keeps_it_until_an_admin_answers(): void
    {
        $this->confirmed('pro');
        $billing = app(SubscriptionService::class);
        $plan = fn () => (new EntitlementService)->planFor($this->supplier)->code;
        $this->travelTo(SupplierSubscription::sole()->current_period_end->copy()->addMinute());
        $billing->advance();
        $graceEnd = SupplierSubscription::sole()->grace_ends_at;
        $this->travelTo($graceEnd->copy()->subHour());
        $payment = $this->checkout('pro', ['idempotency_key' => 'sent-within-grace-01'])->assertCreated()->json('data.id');

        $this->travelTo($graceEnd->copy()->addDays(3));
        $billing->advance();
        $this->assertSame(['past_due', 'pro'], [SupplierSubscription::sole()->status->value, $plan()]);

        // Refused: the plan ends on the next run. A payment sent only now does not bring it back by itself.
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$payment}/reject", ['reason' => 'No such reference'])->assertOk();
        $this->assertSame('free', $plan());
        $this->checkout('pro', ['payer_reference' => 'GC-77777', 'idempotency_key' => 'sent-after-grace-001'])->assertCreated();
        $this->assertSame('free', $plan());
        $billing->advance();
        $this->assertSame('expired', SupplierSubscription::oldest('id')->first()->status->value);
    }

    public function test_a_team_member_sees_the_payment_without_the_receipt_number_of_the_owner(): void
    {
        $this->checkout('pro')->assertCreated();
        $editor = $this->memberOf($this->supplier);
        $this->supplier->members()->updateExistingPivot($editor->id, ['role' => SupplierMemberRole::Editor->value]);
        $editor->assignRole('supplier');
        $this->actingAs($editor)->getJson($this->url('billing'))->assertOk()->assertJsonPath('data.can_manage', false)
            ->assertJsonPath('data.pending_payment.payer_reference', null)->assertJsonPath('data.payments.0.payer_reference', null);
        $this->assertNotNull($this->actingAs($this->owner)->getJson($this->url('billing'))->json('data.payments.0.payer_reference'));
    }

    public function test_the_admin_finds_ended_plans_but_no_checkout_that_was_never_confirmed(): void
    {
        $this->confirmed('pro');
        app(SubscriptionService::class)->end(SupplierSubscription::sole(), $this->admin, 'Test');
        $this->checkout('premium', ['idempotency_key' => 'never-confirmed-0001'])->assertCreated();
        app(SubscriptionService::class)->reject(SubscriptionPayment::latest('id')->first(), $this->admin, 'No such reference');

        $this->actingAs($this->admin)->getJson('/api/v1/admin/subscriptions')->assertOk()->assertJsonCount(0, 'data');
        $all = $this->getJson('/api/v1/admin/subscriptions?status=all')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.status', 'expired');
        $this->assertNotNull($all->json('data.0.ended_at'));
    }

    public function test_without_grace_days_a_waiting_payment_still_keeps_the_plan(): void
    {
        PlatformSetting::forceCreate(['setting_key' => SubscriptionService::GRACE_KEY, 'value' => '0', 'value_type' => 'integer']);
        $this->confirmed('pro');
        $end = SupplierSubscription::sole()->current_period_end;
        $this->travelTo($end->copy()->subDay());
        $this->checkout('pro', ['idempotency_key' => 'sent-before-the-end-1'])->assertCreated();
        $this->travelTo($end->copy()->addDay());
        app(SubscriptionService::class)->advance();
        app(SubscriptionService::class)->advance();

        $this->assertSame('past_due', SupplierSubscription::sole()->status->value);
        $this->assertSame('pro', (new EntitlementService)->planFor($this->supplier)->code);
        $notice = $this->owner->notifications()->get()->firstWhere('data.type', 'subscription_past_due')->data;
        $this->assertSame('We are checking your payment', $notice['title']);
    }

    public function test_a_payment_confirmed_long_after_the_period_gives_the_full_paid_time_from_now(): void
    {
        $this->confirmed('pro');
        $end = SupplierSubscription::sole()->current_period_end;
        $this->travelTo($end->copy()->subDay());
        $id = $this->checkout('pro', ['idempotency_key' => 'sent-before-the-end-2'])->assertCreated()->json('data.id');
        $this->travelTo($end->copy()->addDays(40));
        app(SubscriptionService::class)->advance();
        $this->assertTrue($this->actingAs($this->owner)->getJson($this->url('billing'))->assertOk()->json('data.plan_held'));

        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$id}/confirm")->assertOk();
        app(SubscriptionService::class)->advance();
        $subscription = SupplierSubscription::sole();
        $this->assertSame('active', $subscription->status->value);
        $this->assertTrue($subscription->current_period_end->equalTo(now()->startOfSecond()->addMonthNoOverflow()));
        $this->assertSame('pro', (new EntitlementService)->planFor($this->supplier)->code);
        $this->assertFalse($this->actingAs($this->owner)->getJson($this->url('billing'))->json('data.plan_held'));
    }

    public function test_a_payment_confirmed_during_grace_continues_from_the_end_of_the_paid_period(): void
    {
        $this->confirmed('pro');
        $end = SupplierSubscription::sole()->current_period_end;
        $this->travelTo($end->copy()->addDays(2));
        app(SubscriptionService::class)->advance();
        $id = $this->checkout('pro', ['idempotency_key' => 'sent-during-grace-1'])->assertCreated()->json('data.id');
        $this->travelTo($end->copy()->addDays(5));
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$id}/confirm")->assertOk();
        $this->assertTrue(SupplierSubscription::sole()->current_period_end->equalTo($end->copy()->addMonthNoOverflow()));
    }

    public function test_a_payment_rejected_during_grace_says_until_when_to_pay_again(): void
    {
        $this->confirmed('pro');
        $end = SupplierSubscription::sole()->current_period_end;
        $this->travelTo($end->copy()->subDay());
        $this->checkout('pro', ['idempotency_key' => 'sent-before-the-end-3'])->assertCreated();
        $this->travelTo($end->copy()->addDays(2));
        app(SubscriptionService::class)->advance();
        app(SubscriptionService::class)->reject(SubscriptionPayment::latest('id')->first(), $this->admin, 'No such reference');

        $by = $end->copy()->addDays(7)->timezone('Asia/Manila')->format('F j, Y');
        $this->assertSame("We could not confirm your payment. Send a payment by {$by} to keep your plan. Reason: No such reference", $this->owner->notifications()->get()->firstWhere('data.type', 'payment_rejected')->data['body']);
    }

    public function test_a_paid_year_is_not_changed_to_a_plan_without_a_yearly_price(): void
    {
        SubscriptionPlan::where('code', 'pro')->update(['price_annual' => '1990.00']);
        SubscriptionPlan::where('code', 'premium')->update(['price_annual' => null]);
        $id = $this->checkout('pro', ['billing_interval' => 'annual'])->assertCreated()->json('data.id');
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$id}/confirm")->assertOk();
        $url = '/api/v1/admin/subscriptions/'.SupplierSubscription::sole()->ulid.'/change';
        $this->postJson($url, ['plan_code' => 'premium', 'reason' => 'Upgrade'])->assertUnprocessable();
        $this->assertSame('active', SupplierSubscription::sole()->status->value);

        SubscriptionPlan::where('code', 'premium')->update(['price_annual' => '3990.00']);
        $this->postJson($url, ['plan_code' => 'premium', 'reason' => 'Upgrade'])->assertCreated()->assertJsonPath('data.granted', false)->assertJsonPath('data.price_amount', '3990.00');
    }

    public function test_the_photo_limit_is_applied_again_when_an_album_or_its_service_changes(): void
    {
        $photos = collect(range(0, 13))->map(fn ($i) => $this->publicPhoto($this->supplier, ['sort_order' => $i]));
        app(PortfolioService::class)->applyPhotoCap($this->supplier);
        $this->assertSame(12, $this->visible());
        $category = SupplierCategory::query()->firstOr(fn () => SupplierCategory::factory()->create())->id;
        $service = fn (): string => SupplierService::query()->forceCreate(['supplier_id' => $this->supplier->id, 'name' => 'Backdrops', 'is_active' => true, 'supplier_category_id' => $category])->ulid;
        $linked = $service();
        $this->actingAs($this->owner);
        $album = $this->postJson($this->url('albums'), ['title' => 'Backdrops'])->assertCreated()->json('data.id');
        $photos->take(5)->each(fn ($photo) => $this->patchJson($this->url("portfolio/{$photo->ulid}"), ['album' => $album])->assertOk());

        // Photos of a linked album use the catalog slots, so the two the plan hid fit again.
        $this->patchJson($this->url("albums/{$album}"), ['service' => $linked])->assertOk();
        $this->assertSame(14, $this->visible());
        $this->deleteJson($this->url("services/{$linked}"))->assertNoContent();
        $this->assertSame(12, $this->visible());

        $this->patchJson($this->url("albums/{$album}"), ['service' => $service()])->assertOk();
        $this->assertSame(14, $this->visible());
        $this->deleteJson($this->url("albums/{$album}"))->assertNoContent();
        $this->assertSame(12, $this->visible());
    }

    public function test_a_plan_is_not_changed_while_a_payment_waits_or_after_the_paid_period(): void
    {
        $this->confirmed('pro');
        $subscription = SupplierSubscription::sole();
        $url = "/api/v1/admin/subscriptions/{$subscription->ulid}/change";
        $body = ['plan_code' => 'premium', 'reason' => 'Free upgrade'];
        $payment = $subscription->payments()->sole();
        $payment->forceFill(['status' => 'pending'])->save();
        $this->actingAs($this->admin)->postJson($url, $body)->assertConflict()->assertJsonPath('error.code', 'PAYMENT_PENDING');
        $payment->forceFill(['status' => 'confirmed'])->save();

        $this->travelTo($subscription->current_period_end->copy()->addMinute());
        app(SubscriptionService::class)->advance();
        $this->actingAs($this->admin)->postJson($url, $body)->assertConflict()->assertJsonPath('error.code', 'SUBSCRIPTION_PAST_DUE');
        $this->assertSame('pro', SupplierSubscription::sole()->plan->code);
    }

    public function test_plan_editor_changes_values_audits_them_and_reapplies_photo_limits(): void
    {
        $this->confirmed('premium');
        collect(range(0, 14))->each(fn ($i) => $this->publicPhoto($this->supplier, ['sort_order' => $i]));

        $this->actingAs($this->admin)->getJson('/api/v1/admin/plans')->assertOk()
            ->assertJsonPath('data.plans.2.code', 'premium')->assertJsonPath('data.plans.2.current_subscribers', 1)
            ->assertJsonPath('data.settings.subscription_grace_days', 7);
        $this->actingAs($this->admin)->patchJson('/api/v1/admin/plans/premium', ['price_monthly' => 449, 'limits' => ['portfolio.max_photos' => '10']])->assertOk();
        $this->assertSame(10, $this->visible());
        $this->assertSame('449.00', SubscriptionPlan::where('code', 'premium')->value('price_monthly'));
        $this->assertSame('399.00', SupplierSubscription::sole()->price_amount); // Price snapshot kept.
        $this->assertTrue(AuditLog::where('action', 'plan.updated')->exists());

        $this->actingAs($this->admin)->patchJson('/api/v1/admin/plans/premium', ['limits' => ['analytics.level' => 'gold']])->assertUnprocessable();
        $this->actingAs($this->admin)->patchJson('/api/v1/admin/plans/premium', ['limits' => ['service_areas.max' => '-1']])->assertUnprocessable();
        $this->actingAs($this->admin)->patchJson('/api/v1/admin/plans/premium', ['limits' => ['service_areas.max' => '0']])->assertUnprocessable(); // would take every business on it offline
        $this->actingAs($this->admin)->patchJson('/api/v1/admin/plans/free', ['is_active' => false])->assertUnprocessable();
        $this->actingAs($this->admin)->patchJson('/api/v1/admin/plans/free', ['price_monthly' => 10])->assertUnprocessable();
        $this->actingAs($this->admin)->patchJson('/api/v1/admin/billing-settings', ['payment_instructions' => 'BDO 1234 (test)', 'subscription_grace_days' => 3])->assertOk()
            ->assertJsonPath('data.settings.payment_instructions', 'BDO 1234 (test)')->assertJsonPath('data.settings.subscription_grace_days', 3);
    }

    /** O-13: direct inquiries are open on every plan (BR-110), so there is no switch for them. */
    public function test_direct_inquiries_are_not_a_plan_setting(): void
    {
        $migration = require database_path('migrations/2026_12_25_100000_remove_direct_inquiries_plan_feature.php');
        $limits = fn (): array => DB::table('subscription_limits')->orderBy('subscription_plan_id')->orderBy('subscription_feature_id')->get(['subscription_plan_id', 'subscription_feature_id', 'value'])->map(fn ($l) => (array) $l)->all();
        $before = $limits();
        $migration->down();
        $this->assertCount(count($before) + 3, $limits()); // an install from before: one value per plan
        $migration->up();
        $this->assertSame($before, $limits());

        $features = $this->actingAs($this->admin)->getJson('/api/v1/admin/plans')->assertOk()->json('data.features');
        $this->assertNotContains('inquiries.direct', array_column($features, 'key'));
        $this->actingAs($this->admin)->patchJson('/api/v1/admin/plans/free', ['limits' => ['inquiries.direct' => 'false']])->assertUnprocessable();
    }

    public function test_deleting_the_business_ends_its_plan_and_voids_a_waiting_payment_but_keeps_history(): void
    {
        $confirmed = $this->confirmed('pro');
        $waiting = $this->checkout('premium')->json('data.id');
        $this->actingAs($this->owner)->deleteJson("/api/v1/supplier/businesses/{$this->supplier->ulid}", ['confirm_name' => $this->supplier->name])->assertNoContent();

        $this->assertSame(0, SupplierSubscription::query()->current()->count());
        $this->assertSame('void', SubscriptionPayment::where('ulid', $waiting)->value('status')->value);
        // An admin can still refund the confirmed payment.
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$confirmed}/refund", ['amount' => '50', 'reason' => 'Closed business', 'idempotency_key' => 'refund-key-closed1'])->assertOk();
    }

    public function test_a_granted_plan_that_is_not_offered_still_shows_as_the_current_plan(): void
    {
        SubscriptionPlan::whereIn('code', ['pro', 'premium'])->update(['is_public' => false]);
        $this->actingAs($this->owner)->getJson($this->url('billing'))->assertOk()->assertJsonCount(1, 'data.plans');

        $this->actingAs($this->admin)->postJson('/api/v1/admin/subscriptions/grant', ['supplier' => $this->supplier->slug, 'plan_code' => 'premium', 'days' => 30, 'reason' => 'Launch partner'])->assertCreated();
        $plans = $this->actingAs($this->owner)->getJson($this->url('billing'))->assertOk()->json('data.plans');
        $this->assertSame(['free', 'premium'], array_column($plans, 'code'));
        $this->assertTrue($plans[1]['is_current']);
        $this->assertFalse($plans[1]['offered']);
        $this->checkout('premium')->assertUnprocessable();

        SubscriptionPlan::where('code', 'premium')->update(['is_public' => true]);
        $this->assertSame([false, true], array_column($this->actingAs($this->owner)->getJson($this->url('billing'))->json('data.plans'), 'offered'));
    }

    public function test_offer_reads_booleans_like_entitlements_and_leaves_out_missing_limits(): void
    {
        $premium = SubscriptionPlan::where('code', 'premium')->firstOrFail();
        $feature = fn (string $key) => SubscriptionFeature::where('feature_key', $key)->value('id');
        $premium->limits()->where('subscription_feature_id', $feature('featured.eligible'))->update(['value' => '1']);
        $premium->limits()->where('subscription_feature_id', $feature('service_areas.max'))->delete();

        $offer = collect($this->actingAs($this->owner)->getJson($this->url('billing'))->assertOk()->json('data.plans'))->firstWhere('code', 'premium');
        $this->assertTrue($offer['limits']['featured_eligible']);
        $this->assertTrue($offer['limits']['leads_matching']);
        $this->assertArrayNotHasKey('service_areas', $offer['limits']);
        $this->assertSame(60, $offer['limits']['portfolio_photos']);
        $this->assertSame('3990.00', $offer['price_annual']);
    }

    public function test_photo_and_annual_price_migration_only_changes_untouched_seed_values(): void
    {
        $migration = require database_path('migrations/2026_12_24_300000_raise_paid_plan_photos_and_set_annual_prices.php');
        $feature = SubscriptionFeature::where('feature_key', 'portfolio.max_photos')->value('id');
        $state = fn () => SubscriptionPlan::whereIn('code', ['pro', 'premium'])->orderBy('sort_order')->get()
            ->map(fn ($plan) => [$plan->limits()->where('subscription_feature_id', $feature)->value('value'), $plan->price_annual])->all();
        $set = function (string $code, string $photos, ?int $annual) use ($feature) {
            $plan = SubscriptionPlan::where('code', $code)->firstOrFail();
            $plan->forceFill(['price_annual' => $annual])->save();
            $plan->limits()->where('subscription_feature_id', $feature)->update(['value' => $photos]);
        };

        $this->assertSame([['30', '1990.00'], ['60', '3990.00']], $state()); // the seeder already uses the new values
        $set('pro', '12', null);
        $set('premium', '20', null);
        $migration->up();
        $this->assertSame([['30', '1990.00'], ['60', '3990.00']], $state());
        $migration->down();
        $this->assertSame([['12', null], ['20', null]], $state());

        $set('pro', '25', 1500); // an admin's own values are kept both ways
        $migration->up();
        $this->assertSame(['25', '1500.00'], $state()[0]);
        $migration->down();
        $this->assertSame(['25', '1500.00'], $state()[0]);
    }

    private function confirmed(string $plan): string
    {
        $payment = $this->checkout($plan)->assertCreated()->json('data.id');
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$payment}/confirm")->assertOk();

        return $payment;
    }

    private function visible(): int
    {
        return $this->supplier->portfolioItems()->where('visibility', 'visible')->count();
    }

    private function checkout(string $plan, array $overrides = [])
    {
        return $this->actingAs($this->owner)->postJson($this->url('billing/checkout'), $this->body($plan, $overrides));
    }

    private function body(string $plan, array $overrides = []): array
    {
        return [...['plan_code' => $plan, 'billing_interval' => 'monthly', 'method' => 'gcash_manual', 'payer_reference' => 'REF-123456', 'idempotency_key' => (string) Str::uuid()], ...$overrides];
    }

    private function url(string $path): string
    {
        return "/api/v1/supplier/businesses/{$this->supplier->ulid}/{$path}";
    }
}
