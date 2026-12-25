<?php

namespace App\Http\Resources\Billing;

use App\Models\SupplierSubscription;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin SupplierSubscription */
class SubscriptionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->ulid,
            'plan' => ['code' => $this->plan->code, 'name' => $this->plan->name],
            'status' => $this->status->value,
            'billing_interval' => $this->billing_interval->value,
            'price_amount' => $this->price_amount,
            'current_period_start' => $this->current_period_start?->toIso8601String(),
            'current_period_end' => $this->current_period_end?->toIso8601String(),
            'grace_ends_at' => $this->grace_ends_at?->toIso8601String(),
            'cancel_at_period_end' => $this->cancel_at_period_end,
            'granted' => $this->isGranted(),
            'trial' => $this->isTrial(),
            'ended_at' => ($this->expired_at ?? $this->cancelled_at)?->toIso8601String(),
            // Admin lists only (loaded there).
            'supplier' => $this->whenLoaded('supplier', fn () => ['name' => $this->supplier->name, 'slug' => $this->supplier->slug, 'id' => $this->supplier->ulid]),
        ];
    }
}
