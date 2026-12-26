<?php

namespace Tests\Feature\Security;

use App\Models\SubscriptionPayment;
use App\Models\SupplierSubscription;
use App\Services\Billing\SubscriptionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BillingFixtures;
use Tests\TestCase;

class BillingAbuseTest extends TestCase
{
    use BillingFixtures, RefreshDatabase;

    public function test_price_status_and_owner_sent_by_the_client_are_ignored_and_nothing_is_active_before_the_admin(): void
    {
        $id = $this->checkout('pro', [
            'amount' => '0.01', 'price_amount' => '0.01', 'status' => 'confirmed', 'confirmed_at' => now()->toIso8601String(),
            'currency' => 'USD', 'supplier_id' => 999, 'current_period_end' => '2099-01-01', 'granted' => true,
        ])->assertCreated()->assertJsonPath('data.status', 'pending')->json('data.id');

        $payment = SubscriptionPayment::where('ulid', $id)->sole();
        $this->assertSame('399.00', (string) $payment->amount);
        $this->assertSame($this->supplier->id, $payment->supplier_id);
        $this->assertSame('pending_payment', SupplierSubscription::sole()->status->value);
        $this->getJson($this->url('stats?days=90'))->assertUnprocessable();
        // The supplier cannot confirm their own payment.
        $this->postJson("/api/v1/admin/payments/{$id}/confirm")->assertForbidden();
        $this->assertSame('pending', $payment->fresh()->status->value);
    }

    public function test_a_withdrawn_or_rejected_payment_can_never_be_confirmed(): void
    {
        $withdrawn = $this->checkout('pro')->assertCreated()->json('data.id');
        $this->postJson($this->url("billing/payments/{$withdrawn}/withdraw"))->assertSuccessful();
        $rejected = $this->checkout('pro')->assertCreated()->json('data.id');
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$rejected}/reject", ['reason' => 'No such payment'])->assertOk();

        foreach ([$withdrawn, $rejected] as $id) {
            $this->postJson("/api/v1/admin/payments/{$id}/confirm")->assertStatus(409);
        }
        $this->assertSame(0, SupplierSubscription::query()->current()->count());
        // Nor can the supplier withdraw a payment that is already decided.
        $this->actingAs($this->owner)->postJson($this->url("billing/payments/{$rejected}/withdraw"))->assertStatus(409);
    }

    public function test_odd_refund_amounts_are_refused(): void
    {
        $payment = $this->confirmed('pro');
        foreach (['0', '-1', '-399.00', '1e2', '0.001', 'NaN', 'INF', '399.01', '99999999999999'] as $i => $amount) {
            $status = $this->postJson("/api/v1/admin/payments/{$payment}/refund", ['amount' => $amount, 'reason' => 'Probe refund', 'idempotency_key' => "refund-probe-00000{$i}"])->status();
            $this->assertSame(422, $status, "Refund of {$amount}");
        }
        $this->assertSame('confirmed', SubscriptionPayment::where('ulid', $payment)->sole()->status->value);
    }

    public function test_a_reference_with_look_alike_characters_is_refused(): void
    {
        foreach (["1234\u{2013}567890", "1234\u{200B}567890", "\u{FF11}234567890", '1234,567890', '1234567890*', '----', '- 1 2 3 -'] as $reference) {
            $this->checkout('pro', ['payer_reference' => $reference])->assertUnprocessable();
        }
        $this->checkout('pro', ['payer_reference' => "Ref. no:\t1234\u{A0}567 890"])->assertCreated()->assertJsonPath('data.payer_reference', 'Ref. no: 1234 567 890');
    }

    /** BR-232: one real payment must not activate two businesses without the admin being told. */
    public function test_the_admin_is_warned_when_a_reference_is_used_again_with_other_spacing(): void
    {
        $this->confirmed('pro', ['payer_reference' => '1234 567 890123']);
        foreach (['1234567890123' => 1, 'GCash 1234-567-890123' => 2, '1234567890124' => 0] as $reference => $others) {
            $other = $this->publicSupplier(attributes: ['name' => "Studio {$reference}"]);
            $again = app(SubscriptionService::class)->checkout($other, $this->owner, $this->body('pro', ['payer_reference' => (string) $reference]))[0];
            $row = collect($this->actingAs($this->admin)->getJson('/api/v1/admin/payments?status=all')->assertOk()->json('data'))->firstWhere('id', $again->ulid);
            $this->assertCount($others, $row['same_reference'], (string) $reference);
        }
    }
}
