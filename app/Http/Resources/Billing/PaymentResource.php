<?php

namespace App\Http\Resources\Billing;

use App\Models\SubscriptionPayment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin SubscriptionPayment */
class PaymentResource extends JsonResource
{
    /** Admin view: adds the business and the admin-only notes. */
    public bool $forAdmin = false;

    public function toArray(Request $request): array
    {
        $subscription = $this->subscription;

        return [
            'id' => $this->ulid,
            'plan' => ['code' => $subscription->plan->code, 'name' => $subscription->plan->name],
            'billing_interval' => $subscription->billing_interval->value,
            'amount' => $this->amount,
            'status' => $this->status->value,
            'method' => $this->method->value,
            'payer_reference' => $this->payer_reference,
            'period_start' => $this->period_start?->toDateString(),
            'period_end' => $this->period_end?->toDateString(),
            'reject_reason' => $this->status_reason,
            'refunded_amount' => $this->refunded_amount,
            'refund_reason' => $this->refund_reason,
            'created_at' => $this->created_at->toIso8601String(),
            'confirmed_at' => $this->confirmed_at?->toIso8601String(),
            $this->mergeWhen($this->forAdmin, fn () => [
                'supplier' => ['name' => $this->supplier->name, 'slug' => $this->supplier->slug, 'id' => $this->supplier->ulid],
                'notes' => $this->notes,
            ]),
        ];
    }

    public static function admin(SubscriptionPayment $payment): self
    {
        $resource = new self($payment);
        $resource->forAdmin = true;

        return $resource;
    }
}
