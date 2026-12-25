<?php

namespace App\Models;

use App\Enums\BillingInterval;
use App\Enums\PaymentStatus;
use App\Enums\SubscriptionStatus;
use App\Models\Concerns\HasPublicUlid;
use App\Services\Billing\SubscriptionService;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A supplier's paid plan period (WP-4.2, §10.4). Written only by SubscriptionService. The default (Free) plan
 * has no row: EntitlementService falls back to it. Financial history: never deleted.
 */
class SupplierSubscription extends Model
{
    use HasPublicUlid;

    /** Statuses that grant the plan (§10.3). */
    public const CURRENT = [SubscriptionStatus::Active, SubscriptionStatus::PastDue];

    /** The database default, so a just-created plan answers false and not null. */
    protected $attributes = ['cancel_at_period_end' => false, 'trial_user_id' => null, 'trial_reminders' => 0];

    protected function casts(): array
    {
        return [
            'status' => SubscriptionStatus::class,
            'billing_interval' => BillingInterval::class,
            'price_amount' => 'decimal:2',
            'started_at' => 'datetime',
            'current_period_start' => 'datetime',
            'current_period_end' => 'datetime',
            'grace_ends_at' => 'datetime',
            'cancel_at_period_end' => 'boolean',
            'cancelled_at' => 'datetime',
            'expired_at' => 'datetime',
        ];
    }

    public function scopeCurrent(Builder $query): void
    {
        $query->whereIn('status', self::CURRENT);
    }

    public function isCurrent(): bool
    {
        return in_array($this->status, self::CURRENT, true);
    }

    /** A free trial (WP-4.8). It has no price, so it ends without grace like a given plan. */
    public function isTrial(): bool
    {
        return $this->trial_user_id !== null;
    }

    public function isGranted(): bool
    {
        return $this->granted_by_user_id !== null || (float) $this->price_amount === 0.0;
    }

    /**
     * Whether the plan still applies at this moment, by date: the same end `SubscriptionService::advance()`
     * applies, so a plan lapses on time even when the hourly scheduler did not run.
     * A payment sent before that end keeps the plan until an admin answers it.
     */
    public function grantsPlanNow(?int $graceDays = null): bool
    {
        if (! $this->isCurrent()) {
            return false;
        }
        $end = $this->status === SubscriptionStatus::PastDue ? $this->grace_ends_at : $this->current_period_end;
        if ($end !== null && $this->status === SubscriptionStatus::Active && ! $this->cancel_at_period_end && ! $this->isGranted()) {
            $end = $end->copy()->addDays($graceDays ?? SubscriptionService::graceDays());
        }

        return $end === null || $end->isFuture() || $this->heldByPayment($end);
    }

    /** Whether the business sent a payment for a plan by `$end` that nobody has checked yet: our delay must not end its plan. */
    public function heldByPayment(CarbonInterface $end): bool
    {
        return ! $this->cancel_at_period_end && ! $this->isGranted()
            && SubscriptionPayment::query()->where('supplier_id', $this->supplier_id)->where('purpose', SubscriptionPayment::PURPOSE_PLAN)->where('status', PaymentStatus::Pending)->where('created_at', '<=', $end)->exists();
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class)->withTrashed(); // Billing history outlives a deleted business.
    }

    /** @return BelongsTo<SubscriptionPlan, $this> */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(SubscriptionPlan::class, 'subscription_plan_id');
    }

    /** @return HasMany<SubscriptionPayment, $this> */
    public function payments(): HasMany
    {
        return $this->hasMany(SubscriptionPayment::class);
    }
}
