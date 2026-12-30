<?php

namespace App\Http\Resources\Billing;

use App\Models\SubscriptionPayment;
use App\Services\Billing\FeaturedWeekService;
use App\Services\Billing\SubscriptionService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

/** @mixin SubscriptionPayment */
class PaymentResource extends JsonResource
{
    /** The relations toArray() reads. */
    public const WITH = ['subscription.plan', 'placement.category', 'placement.location'];

    /** Admin view: adds the business and the admin-only notes. */
    public bool $forAdmin = false;

    /** False for team members who are not the owner: the receipt and its number are the owner's. */
    public bool $showReference = true;

    /** @var Collection<int, SubscriptionPayment>|null Admin list only: other payments with the same method and reference. */
    public ?Collection $sameReference = null;

    public function toArray(Request $request): array
    {
        $subscription = $this->subscription; // null for a featured week
        $week = $this->placement;

        return [
            'id' => $this->ulid,
            'purpose' => $this->purpose,
            'plan' => $subscription ? ['code' => $subscription->plan->code, 'name' => $subscription->plan->name] : null,
            'billing_interval' => $subscription?->billing_interval->value,
            'week' => $week ? FeaturedWeekService::present($week) + ($this->forAdmin ? ['suggested_refund' => FeaturedWeekService::suggestedRefund($week)] : []) : null,
            'amount' => $this->amount,
            'status' => $this->status->value,
            'method' => $this->method->value,
            'payer_reference' => $this->showReference ? $this->payer_reference : null,
            'has_receipt' => $this->showReference && $this->receipt_path !== null,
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
                // When the plan ends if a full refund takes the time back; null when it cannot.
                'take_back_ends_at' => SubscriptionService::endAfterTakeBack($this->resource)?->toIso8601String(),
                'same_reference' => $this->when($this->sameReference !== null, fn () => $this->sameReference->map(fn (SubscriptionPayment $other) => [
                    'supplier' => $other->supplier->name,
                    'status' => $other->status->value,
                    'created_at' => $other->created_at->toIso8601String(),
                ])->values()),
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
