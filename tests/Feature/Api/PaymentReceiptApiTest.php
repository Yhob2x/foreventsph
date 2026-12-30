<?php

namespace Tests\Feature\Api;

use App\Models\AuditLog;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Services\Billing\PaymentFiles;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\BillingFixtures;
use Tests\TestCase;

/** WP-4.10: paying with the QR picture and sending the receipt. */
class PaymentReceiptApiTest extends TestCase
{
    use BillingFixtures, RefreshDatabase;

    public function test_a_payment_needs_a_receipt_picture_but_no_reference(): void
    {
        $this->checkout('pro', ['receipt' => null])->assertUnprocessable()->assertJsonValidationErrors('receipt', 'error.details');
        // A real upload: a fake one reports the type of its name, not of its content.
        $file = tempnam(sys_get_temp_dir(), 'receipt');
        file_put_contents($file, '<html><script>alert(1)</script></html>');
        $page = new UploadedFile($file, 'receipt.png', 'image/png', null, true);
        $this->checkout('pro', ['receipt' => $page])->assertUnprocessable()->assertJsonValidationErrors('receipt', 'error.details');
        unlink($file);
        $this->checkout('pro', ['receipt' => UploadedFile::fake()->image('big.png')->size(10241)])->assertUnprocessable();
        $this->assertSame([], Storage::disk('local')->allFiles());

        $this->checkout('pro', ['payer_reference' => '', 'idempotency_key' => 'one-receipt-key-001'])->assertCreated()
            ->assertJsonPath('data.payer_reference', null)->assertJsonPath('data.has_receipt', true)->assertJsonPath('data.amount', '299.00')->assertJsonMissingPath('data.receipt_path');
        // A retry after a lost answer stores nothing more.
        $this->checkout('pro', ['idempotency_key' => 'one-receipt-key-001'])->assertOk();
        $this->assertCount(1, Storage::disk('local')->allFiles());

        $id = SubscriptionPayment::sole()->ulid;
        $this->actingAs($this->admin)->getJson('/api/v1/admin/payments')->assertOk()->assertJsonPath('data.0.same_reference', []);
        $this->postJson("/api/v1/admin/payments/{$id}/confirm")->assertUnprocessable(); // the admin types it from the receipt (WP-9.33)
        $this->postJson("/api/v1/admin/payments/{$id}/confirm", ['payer_reference' => '9001 234 567'])->assertOk()->assertJsonPath('data.status', 'confirmed');
    }

    public function test_only_admins_and_the_owner_open_a_receipt(): void
    {
        $id = $this->checkout('pro')->assertCreated()->json('data.id');
        $receipt = $this->url("billing/payments/{$id}/receipt");
        $response = $this->actingAs($this->owner)->get($receipt)->assertOk()->assertHeader('Content-Type', 'image/png')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->get("/api/v1/admin/payments/{$id}/receipt")->assertForbidden();

        $editor = User::factory()->create()->assignRole('supplier');
        $this->supplier->members()->attach($editor->id, ['role' => 'editor', 'accepted_at' => now()]);
        $this->actingAs($editor)->get($receipt)->assertForbidden();
        $this->getJson($this->url('billing'))->assertOk()->assertJsonPath('data.payments.0.has_receipt', false);
        // Not through another business either.
        $other = $this->publicSupplier();
        $this->actingAs($this->memberOf($other)->assignRole('supplier'))->get("/api/v1/supplier/businesses/{$other->ulid}/billing/payments/{$id}/receipt")->assertNotFound();

        $this->actingAs($this->admin)->get("/api/v1/admin/payments/{$id}/receipt")->assertOk();
        $this->assertSame(1, AuditLog::where('action', 'payment.receipt_viewed')->count());
    }

    public function test_a_super_admin_replaces_and_removes_the_qr_picture(): void
    {
        $url = '/api/v1/admin/billing-settings/payment-qr';
        $send = fn () => $this->postJson($url, ['image' => UploadedFile::fake()->image('qr.png', 80, 80)]);
        $this->actingAs($this->admin)->get($url)->assertNotFound();
        $first = $send()->assertOk()->json('data.settings.payment_qr');
        $second = $send()->assertOk()->json('data.settings.payment_qr');
        $this->assertNotSame($first, $second);
        $this->assertSame([PaymentFiles::qrPath()], Storage::disk('local')->allFiles());
        $this->get($url)->assertOk();

        $this->actingAs($this->owner)->getJson($this->url('billing'))->assertJsonPath('data.payment_qr', $second);
        $this->get($this->url('billing/payment-qr'))->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->deleteJson($url)->assertForbidden();
        // An admin without the plan editor cannot point the money elsewhere.
        $plain = User::factory()->withTwoFactor()->create()->assignRole('admin');
        $this->actingAs($plain);
        $send()->assertForbidden();

        $this->actingAs($this->admin)->deleteJson($url)->assertOk()->assertJsonPath('data.settings.payment_qr', null);
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->assertSame(3, AuditLog::where('action', 'billing.settings_updated')->count());
    }

    public function test_the_migration_lowers_only_untouched_prices(): void
    {
        $migration = require database_path('migrations/2027_01_06_100000_add_payment_receipts_and_lower_pro_price.php');
        $prices = fn () => array_values(SubscriptionPlan::where('code', 'pro')->sole()->only(['price_monthly', 'price_annual']));
        $migration->down();
        $this->assertSame(['399.00', '3990.00'], $prices());
        $migration->up();
        $this->assertSame(['299.00', '2990.00'], $prices());

        $migration->down();
        SubscriptionPlan::where('code', 'pro')->update(['price_monthly' => 249]);
        $migration->up();
        $this->assertSame(['249.00', '2990.00'], $prices());
    }
}
