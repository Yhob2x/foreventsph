<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierStatus;
use App\Http\Controllers\Api\Admin\PaymentController;
use App\Models\AuditLog;
use App\Models\ConsentText;
use App\Models\Notification;
use App\Models\SubscriptionPayment;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\SupplierPackage;
use App\Models\SupplierService;
use App\Models\SupplierSubscription;
use App\Models\User;
use App\Notifications\NoticeMail;
use App\Services\Billing\SubscriptionService;
use App\Services\Suppliers\SupplierProfileService;
use App\Support\Suppliers\SupplierSlug;
use Database\Seeders\ConsentTextSeeder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Notification as Notifier;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\BillingFixtures;
use Tests\TestCase;

/** WP-9.33: what the pre-launch audit found in payments, reminders and admin tools. */
class PreLaunchFixesApiTest extends TestCase
{
    use BillingFixtures, RefreshDatabase;

    private const REASON = ['reason' => 'This shows the work of somebody else.'];

    private function confirm(string $id, array $data = [])
    {
        return $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$id}/confirm", $data);
    }

    public function test_a_business_sends_at_most_ten_payments_a_day_and_a_withdrawn_receipt_is_deleted(): void
    {
        foreach (range(1, SubscriptionService::DAILY_PAYMENTS) as $ignored) {
            $id = $this->checkout('pro')->assertCreated()->json('data.id');
            $this->postJson($this->url("billing/payments/{$id}/withdraw"))->assertOk();
        }
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->assertSame(0, SubscriptionPayment::whereNotNull('receipt_path')->count());
        $this->checkout('pro')->assertStatus(429)->assertJsonPath('error.code', 'RATE_LIMITED');
        $this->travel(25)->hours();
        $this->checkout('pro')->assertCreated();
    }

    public function test_deleting_a_business_voids_its_waiting_payment_and_its_receipt(): void
    {
        $this->checkout('pro')->assertCreated();
        app(SupplierProfileService::class)->delete($this->supplier, $this->owner);
        $payment = SubscriptionPayment::sole();
        $this->assertSame('void', $payment->status->value);
        $this->assertNull($payment->receipt_path);
        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    public function test_an_admin_types_a_missing_reference_and_a_used_one_needs_a_second_yes(): void
    {
        $this->confirmed('pro', ['payer_reference' => 'GC 777 888']);
        $id = $this->checkout('pro', ['payer_reference' => null])->assertCreated()->json('data.id');
        $this->confirm($id)->assertUnprocessable()->assertJsonValidationErrors('payer_reference', 'error.details');
        $this->confirm($id, ['payer_reference' => 'gc777888'])->assertConflict()->assertJsonPath('error.code', 'REFERENCE_USED');
        $this->assertSame('pending', SubscriptionPayment::where('ulid', $id)->sole()->status->value);
        $this->confirm($id, ['payer_reference' => 'gc777888', 'reference_checked' => true])->assertOk()->assertJsonPath('data.status', 'confirmed')->assertJsonPath('data.payer_reference', 'gc777888');
    }

    public function test_a_used_reference_is_looked_up_while_no_other_payment_can_be_confirmed(): void
    {
        $id = $this->checkout('pro', ['payer_reference' => null])->assertCreated()->json('data.id');
        $free = [];
        DB::listen(function ($query) use (&$free): void {
            if (str_contains($query->sql, 'LOWER(payer_reference)')) {
                $lock = Cache::lock(PaymentController::CONFIRM_LOCK, 5);
                $free[] = $lock->get();
            }
        });
        $this->confirm($id, ['payer_reference' => 'GC 123 456'])->assertOk();
        $this->assertSame([false], $free);
        $this->assertTrue(Cache::lock(PaymentController::CONFIRM_LOCK, 5)->get());
    }

    public function test_a_paid_plan_reminds_twice_before_it_ends_and_again_in_the_next_period(): void
    {
        $this->travelTo('2029-03-01 08:00');
        $this->confirmed('pro');
        $titles = fn () => Notification::query()->where('notifiable_id', $this->owner->id)->get()->where('data.type', 'subscription_ending')->count();
        $billing = app(SubscriptionService::class);
        $end = SupplierSubscription::sole()->current_period_end->copy();

        $this->travelTo($end->copy()->subDays(8));
        $billing->advance();
        $this->assertSame(0, $titles());
        $this->travelTo($end->copy()->subDays(6));
        $billing->advance();
        $billing->advance();
        $this->assertSame(1, $titles());
        $this->travelTo($end->copy()->subHours(5));
        $billing->advance();
        $billing->advance();
        $this->assertSame(2, $titles());

        // Paid again: a new period, new reminders. A waiting payment and a cancelled plan stay quiet.
        $this->confirmed('pro');
        $end = SupplierSubscription::sole()->current_period_end->copy();
        $this->travelTo($end->copy()->subDays(6));
        $waiting = $this->checkout('pro')->assertCreated()->json('data.id');
        $billing->advance();
        $this->assertSame(2, $titles());
        $this->actingAs($this->owner)->postJson($this->url("billing/payments/{$waiting}/withdraw"))->assertOk();
        SupplierSubscription::sole()->forceFill(['cancel_at_period_end' => true])->save();
        $billing->advance();
        $this->assertSame(2, $titles());
        SupplierSubscription::sole()->forceFill(['cancel_at_period_end' => false])->save();
        $billing->advance();
        $this->assertSame(3, $titles());
    }

    public function test_admins_get_one_mail_about_waiting_work_and_none_without_work(): void
    {
        Notifier::fake();
        $this->artisan('admin:remind-queues')->assertSuccessful();
        Notifier::assertNothingSent();

        $this->checkout('pro')->assertCreated();
        Notifier::fake();
        $this->artisan('admin:remind-queues')->assertSuccessful();
        Notifier::assertSentToTimes($this->admin, NoticeMail::class, 1);
        Notifier::assertNotSentTo($this->owner, NoticeMail::class);
    }

    public function test_an_address_taken_at_the_same_moment_gets_another_one(): void
    {
        $taken = $this->supplier->slug;
        $calls = [];
        $slug = SupplierSlug::retry(function (bool $random) use ($taken, &$calls): string {
            $calls[] = $random;
            $slug = $random ? SupplierSlug::generate('Bloom Studio', true) : $taken;
            Supplier::factory()->create(['slug' => $slug]);

            return $slug;
        });
        $this->assertSame([false, true], $calls);
        $this->assertMatchesRegularExpression('/^bloom-studio-[a-z0-9]{4}$/', $slug);

        $this->expectException(UniqueConstraintViolationException::class);
        SupplierSlug::retry(fn () => User::factory()->create(['email' => $this->owner->email]));
    }

    public function test_one_account_that_cannot_be_erased_does_not_stop_the_others(): void
    {
        Exceptions::fake();
        [$broken, $fine] = User::factory()->count(2)->create()->all();
        foreach ([$broken, $fine] as $user) {
            $user->forceFill(['status' => 'deactivated', 'deletion_requested_at' => now()->subDays(40)])->save();
        }
        User::updating(fn (User $user) => $user->is($broken) ? throw new \RuntimeException('broken row') : true);
        $this->artisan('account:purge-deleted')->assertFailed();
        $this->assertNotSoftDeleted($broken);
        $this->assertSoftDeleted($fine);
        Exceptions::assertReported(\RuntimeException::class);
    }

    public function test_an_admin_takes_one_package_offline_and_the_owner_cannot_show_it_again(): void
    {
        $package = SupplierPackage::forceCreate(['supplier_id' => $this->supplier->id, 'name' => 'Gold', 'price_type' => 'fixed', 'price_from' => 5000, 'price_unit' => 'per_event', 'is_active' => true]);
        $service = SupplierService::forceCreate(['supplier_id' => $this->supplier->id, 'supplier_category_id' => $this->supplier->categories()->value('supplier_categories.id'), 'name' => 'Coverage', 'is_active' => true]);
        $public = "/api/v1/suppliers/{$this->supplier->slug}";
        $this->actingAs($this->owner)->postJson("/api/v1/admin/packages/{$package->ulid}/remove", self::REASON)->assertForbidden();

        $this->actingAs($this->admin)->postJson("/api/v1/admin/packages/{$package->ulid}/remove")->assertUnprocessable();
        $this->postJson("/api/v1/admin/packages/{$package->ulid}/remove", self::REASON)->assertOk()->assertJsonPath('data.removed', true);
        $this->postJson("/api/v1/admin/packages/{$package->ulid}/remove", self::REASON)->assertConflict();
        $this->getJson($public)->assertOk()->assertJsonCount(0, 'data.packages')->assertJsonCount(1, 'data.services')->assertJsonPath('data.min_package_price', null);
        $this->assertSame($this->admin->id, AuditLog::where('action', 'supplier.package.removed')->sole()->actor_user_id);

        $edit = $this->url("packages/{$package->ulid}");
        $this->actingAs($this->owner)->getJson($this->url('packages'))->assertJsonPath('data.0.removed', true);
        $this->patchJson($edit, ['is_active' => true])->assertUnprocessable()->assertJsonValidationErrors('is_active', 'error.details');
        $this->patchJson($edit, ['name' => 'Gold, corrected'])->assertOk();
        $this->getJson("/api/v1/supplier/businesses/{$this->supplier->ulid}")->assertJsonPath('data.decisions.0.type', 'offering_removed')
            ->assertJsonPath('data.decisions.0.about', 'Gold, corrected')->assertJsonPath('data.decisions.0.reason', self::REASON['reason'])->assertJsonPath('data.decisions.0.can_ask_review', true);

        $this->actingAs($this->admin)->postJson("/api/v1/admin/packages/{$package->ulid}/restore", self::REASON)->assertOk()->assertJsonPath('data.removed', false);
        $this->getJson($public)->assertJsonCount(1, 'data.packages');
        $this->actingAs($this->owner)->getJson("/api/v1/supplier/businesses/{$this->supplier->ulid}")->assertJsonCount(0, 'data.decisions');

        $this->actingAs($this->admin)->postJson("/api/v1/admin/services/{$service->ulid}/remove", self::REASON)->assertOk();
        $this->getJson($public)->assertJsonCount(0, 'data.services');
        $this->getJson("/api/v1/admin/suppliers/{$this->supplier->ulid}")->assertJsonPath('data.services.0.removed', true)->assertJsonPath('data.packages.0.removed', false)
            ->assertJsonPath('data.packages.0.price_basis', 'per event');
        // One its owner already hid is offline as it is.
        $package->refresh()->forceFill(['is_active' => false])->save();
        $this->postJson("/api/v1/admin/packages/{$package->ulid}/remove", self::REASON)->assertConflict();
    }

    public function test_an_admin_removes_a_cover_and_the_owner_reads_why(): void
    {
        $this->profileImages($this->supplier);
        $url = "/api/v1/admin/suppliers/{$this->supplier->ulid}/images/";
        $this->actingAs($this->owner)->postJson("{$url}cover/remove", self::REASON)->assertForbidden();
        $this->actingAs($this->admin)->postJson("{$url}portfolio/remove", self::REASON)->assertNotFound();
        $this->postJson("{$url}cover/remove", self::REASON)->assertNoContent();
        $this->postJson("{$url}cover/remove", self::REASON)->assertConflict();
        $this->assertNull($this->supplier->refresh()->cover_media_asset_id);
        $this->assertNotNull($this->supplier->logo_media_asset_id);
        $this->assertSame(SupplierStatus::Published, $this->supplier->status);
        $this->actingAs($this->owner)->getJson("/api/v1/supplier/businesses/{$this->supplier->ulid}")
            ->assertJsonPath('data.decisions.0.about', 'cover photo')->assertJsonPath('data.decisions.0.can_ask_review', false);
    }

    public function test_suspending_an_account_can_unpublish_the_businesses_it_owns(): void
    {
        $helped = $this->publicSupplier();
        $helped->members()->attach($this->owner->id, ['role' => 'editor', 'accepted_at' => now()]);
        $draft = $this->publicSupplier(false);
        $draft->members()->attach($this->owner->id, ['role' => 'owner', 'accepted_at' => now()]);
        $url = "/api/v1/admin/users/{$this->owner->ulid}";

        $this->actingAs($this->admin)->postJson("{$url}/suspend", self::REASON)->assertOk();
        $this->assertSame(SupplierStatus::Published, $this->supplier->refresh()->status);
        $this->postJson("{$url}/reinstate", self::REASON)->assertOk();
        $this->postJson("{$url}/suspend", [...self::REASON, 'unpublish_businesses' => true])->assertOk();
        $this->assertSame(SupplierStatus::Unpublished, $this->supplier->refresh()->status);
        $this->assertSame(SupplierStatus::Published, $helped->refresh()->status);
        $this->assertSame(SupplierStatus::Draft, $draft->refresh()->status);
    }

    public function test_the_supplier_directory_filters_by_plan_town_category_and_verification(): void
    {
        $this->supplier->forceFill(['base_location_id' => $this->fixtureCity->id])->save();
        $other = $this->publicSupplier(attributes: ['verification_status' => 'verified', 'base_location_id' => null]);
        $this->confirmed('pro');
        $names = fn (string $query) => $this->actingAs($this->admin)->getJson("/api/v1/admin/suppliers?{$query}")->assertOk()->json('data.*.id');

        $this->assertSame([$this->supplier->ulid], $names('plan=pro'));
        $this->assertSame([$other->ulid], $names('plan=free'));
        $this->assertSame([$this->supplier->ulid], $names('location=kabankalan-city'));
        $this->assertSame([$other->ulid], $names('verification=verified'));
        $this->assertCount(2, $names('category=photography'));
        $this->assertSame([], $names('category=catering'));
        $this->getJson('/api/v1/admin/suppliers?verification=nonsense')->assertUnprocessable();
        $this->assertContains(['code' => 'pro', 'name' => 'Pro'], $this->getJson('/api/v1/admin/suppliers')->json('plans'));
    }

    public function test_the_inquiry_list_shows_scores_but_never_people_or_messages(): void
    {
        $this->seed(ConsentTextSeeder::class);
        foreach ([[10, false], [80, true]] as [$score, $spam]) {
            SupplierInquiry::forceCreate(['supplier_id' => $this->supplier->id, 'consent_text_id' => ConsentText::value('id'), 'consent_given_at' => now(), 'contact_name' => 'Maria Private', 'contact_email' => 'maria@example.test', 'message' => 'Secret garden', 'spam_score' => $score, 'is_spam_flagged' => $spam]);
        }
        $this->getJson('/api/v1/admin/inquiries')->assertUnauthorized();
        $this->actingAs($this->owner)->getJson('/api/v1/admin/inquiries')->assertForbidden();
        $this->actingAs($this->admin)->getJson('/api/v1/admin/inquiries')->assertOk()->assertJsonCount(2, 'data')
            ->assertDontSee('Maria')->assertDontSee('maria@')->assertDontSee('Secret garden')->assertJsonPath('data.0.supplier.name', $this->supplier->name);
        $this->getJson('/api/v1/admin/inquiries?show=spam')->assertJsonCount(1, 'data')->assertJsonPath('data.0.spam_score', 80);
        $this->getJson('/api/v1/admin/inquiries?q=nobody')->assertJsonCount(0, 'data');
    }

    public function test_the_report_counts_paying_businesses_trials_and_who_stopped(): void
    {
        $this->travelTo('2029-03-01 08:00');
        $growth = fn () => $this->actingAs($this->admin)->getJson('/api/v1/admin/kpis?days=30')->assertOk()->json('data.growth');
        $this->actingAs($this->owner)->postJson($this->url('billing/trial'))->assertCreated();
        $now = $growth();
        $this->assertSame([0, 1, 1], [$now['paying_now'], $now['trials_now'], $now['trials_started']]);
        $this->assertNull($now['trial_conversion']['value']);

        $this->confirmed('pro');
        $now = $growth();
        $this->assertSame([1, 0], [$now['paying_now'], $now['trials_now']]);
        $this->assertEquals(['value' => 1, 'numerator' => 1, 'denominator' => 1], $now['trial_conversion']);
        $this->assertSame(0, $now['churn']['denominator']);

        // The paid time ends in the next period, and nobody pays again.
        $this->travelTo(SupplierSubscription::where('price_amount', '>', 0)->sole()->current_period_end->copy()->addDays(20));
        app(SubscriptionService::class)->advance();
        app(SubscriptionService::class)->advance();
        $now = $growth();
        $this->assertSame(0, $now['paying_now']);
        $this->assertEquals(['value' => 1, 'numerator' => 1, 'denominator' => 1], $now['churn']);
    }

    public function test_the_supplier_page_offers_smaller_covers_and_loads_one_early(): void
    {
        $this->withoutVite();
        $this->profileImages($this->supplier);
        $variant = fn (int $w) => ['disk' => 'public', 'path' => "c/{$w}.webp", 'width' => $w, 'height' => $w, 'mime_type' => 'image/webp'];
        $this->supplier->cover->forceFill(['variants' => ['card' => $variant(800), 'large' => $variant(1600)]])->save();
        $srcset = $this->getJson("/api/v1/suppliers/{$this->supplier->slug}")->assertOk()->json('data.cover_srcset');
        $this->assertStringContainsString('800w', $srcset);
        $this->get("/suppliers/{$this->supplier->slug}")->assertOk()->assertSee('imagesrcset="'.e($srcset).'" imagesizes="100vw"', false);
    }
}
