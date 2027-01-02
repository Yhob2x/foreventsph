<?php

namespace App\Services\Billing;

use App\Enums\BillingInterval;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\PaymentTransactionType;
use App\Enums\SubscriptionStatus;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\PaymentTransaction;
use App\Models\PlatformSetting;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierSubscription;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Entitlements\EntitlementService;
use App\Services\Promo\PromoStudioService;
use App\Services\Suppliers\PortfolioService;
use App\Support\Audit\AuditLogger;
use Carbon\CarbonInterface;
use Closure;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Subscriptions with manual payment confirmation (WP-4.2, MASTER_BLUEPRINT §10.4, plan 2026-12-23-phase-4).
 * Every change runs in one transaction under the supplier row lock, is audited, and re-applies the plan's limits.
 */
class SubscriptionService
{
    public const INSTRUCTIONS_KEY = 'payment_instructions';

    public const GRACE_KEY = 'subscription_grace_days';

    public const TRIAL_KEY = 'subscription_trial_days';

    /** Plans and featured weeks together, withdrawn ones included. */
    public const DAILY_PAYMENTS = 10;

    private const BACK_ON_FREE = 'Your business is back on the Free plan. Nothing is deleted: photos and service areas over its limits are hidden.';

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly EntitlementService $entitlements,
        private readonly PortfolioService $portfolio,
        private readonly PromoStudioService $promo,
        private readonly FeaturedWeekService $weeks,
    ) {}

    public static function paymentInstructions(): string
    {
        return trim((string) PlatformSetting::valueOf(self::INSTRUCTIONS_KEY, ''));
    }

    public static function graceDays(): int
    {
        return max(0, (int) PlatformSetting::valueOf(self::GRACE_KEY, 7));
    }

    public static function trialDays(): int
    {
        return max(1, (int) PlatformSetting::valueOf(self::TRIAL_KEY, 14));
    }

    /** The paid plan suppliers can choose now, or null while none is on sale or payments are closed. */
    public static function offeredPlan(): ?SubscriptionPlan
    {
        return self::paymentInstructions() === '' ? null
            : SubscriptionPlan::query()->where('is_active', true)->where('is_public', true)->where('is_default', false)->orderBy('sort_order')->orderBy('id')->first();
    }

    /**
     * The plan this owner can try with this business, or null: published, on Free, a plan on sale, and neither the
     * business nor the owner had a trial (WP-4.8).
     */
    public static function trialPlan(Supplier $supplier, User $owner): ?SubscriptionPlan
    {
        return $supplier->status === SupplierStatus::Published && self::current($supplier) === null && ! self::hadTrial($supplier, $owner)
            ? self::offeredPlan() : null;
    }

    private static function hadTrial(Supplier $supplier, User $owner): bool
    {
        return SupplierSubscription::query()->whereNotNull('trial_user_id')
            ->where(fn ($q) => $q->where('supplier_id', $supplier->id)->orWhere('trial_user_id', $owner->id))->exists();
    }

    /** Pro for a while without payment (WP-4.8). It ends by itself on Free; a payment meanwhile is added after it (BR-233). */
    public function startTrial(Supplier $supplier, User $owner): SupplierSubscription
    {
        $used = fn () => new ApiException(409, 'TRIAL_USED', 'You already used the free trial. You can choose a plan any time.');
        try {
            return DB::transaction(function () use ($supplier, $owner, $used) {
                $locked = $this->lock($supplier);
                if (self::hadTrial($locked, $owner)) {
                    throw $used();
                }
                $plan = self::trialPlan($locked, $owner)
                    ?? throw new ApiException(409, 'TRIAL_NOT_AVAILABLE', 'The free trial is for a published business on the Free plan, while paid plans are on sale.');
                $trial = $this->give($locked, $plan, null, now()->addDays(self::trialDays()), $owner);
                $this->audit->record('subscription.trial_started', $owner, $trial, changes: ['plan' => $plan->code, 'ends_at' => $trial->current_period_end->toIso8601String()]);
                $this->planChanged($locked);
                $this->promo->leadBack($locked);

                return $trial;
            });
        } catch (UniqueConstraintViolationException) {
            throw $used(); // The same owner started one for another business at the same moment.
        }
    }

    public static function current(Supplier $supplier): ?SupplierSubscription
    {
        return $supplier->subscriptions()->current()->with('plan')->first();
    }

    /**
     * The supplier paid outside the platform and sends the receipt (P4-3, WP-4.10). Same plan as the current paid
     * subscription = renewal (P4-5); another plan or period = a new subscription that starts on confirmation and keeps the
     * time left (BR-233).
     *
     * @param  array{plan_code: string, billing_interval: string, method: string, payer_reference?: ?string, receipt?: UploadedFile, idempotency_key: string}  $data
     * @return array{0: SubscriptionPayment, 1: bool} the payment and whether it was created now
     */
    public function checkout(Supplier $supplier, User $user, array $data): array
    {
        return DB::transaction(function () use ($supplier, $user, $data) {
            $locked = $this->lock($supplier);
            $existing = SubscriptionPayment::query()->where('idempotency_key', $data['idempotency_key'])->first();
            if ($existing !== null) {
                if ($existing->supplier_id !== $locked->id) {
                    throw new ApiException(409, 'IDEMPOTENCY_KEY_REUSED', 'This checkout key was already used.');
                }

                return [$existing, false];
            }
            if ($locked->status === SupplierStatus::Suspended) {
                throw ApiException::supplierSuspended();
            }
            if (self::paymentInstructions() === '') {
                throw ValidationException::withMessages(['plan_code' => 'Paid plans are not open for payment yet.']);
            }
            $plan = SubscriptionPlan::query()->where('code', $data['plan_code'])->where('is_active', true)->where('is_public', true)->where('is_default', false)->first();
            if ($plan === null) {
                throw ValidationException::withMessages(['plan_code' => 'This plan is not offered.']);
            }
            $interval = BillingInterval::from($data['billing_interval']);
            $price = $interval === BillingInterval::Annual ? $plan->price_annual : $plan->price_monthly;
            if ($price === null || (float) $price <= 0) {
                throw ValidationException::withMessages(['billing_interval' => 'This plan has no price for that billing period.']);
            }
            if ($locked->subscriptions()->whereHas('payments', fn ($q) => $q->where('status', PaymentStatus::Pending))->exists()) {
                throw new ApiException(409, 'PAYMENT_PENDING', 'A payment is already waiting for confirmation. Withdraw it first to send another.');
            }

            self::assertFewToday($locked);

            $current = self::current($locked);
            $renewal = $current !== null && ! $current->isGranted() && $current->subscription_plan_id === $plan->id && $current->billing_interval === $interval;
            $subscription = $renewal ? $current : SupplierSubscription::query()->forceCreate([
                'supplier_id' => $locked->id,
                'subscription_plan_id' => $plan->id,
                'status' => SubscriptionStatus::PendingPayment,
                'billing_interval' => $interval,
                'price_amount' => $price,
            ]);
            $payment = SubscriptionPayment::query()->forceCreate([
                'supplier_subscription_id' => $subscription->id,
                'supplier_id' => $locked->id,
                'amount' => $renewal ? $current->price_amount : $price,
                'status' => PaymentStatus::Pending,
                'method' => PaymentMethod::from($data['method']),
                'payer_reference' => $data['payer_reference'] ?? null,
                'receipt_path' => isset($data['receipt']) ? PaymentFiles::keepReceipt($data['receipt'], $locked) : null,
                'submitted_by_user_id' => $user->id,
                'idempotency_key' => $data['idempotency_key'],
            ]);
            $this->audit->record('payment.submitted', $user, $payment, changes: ['plan' => $plan->code, 'amount' => $payment->amount, 'renewal' => $renewal]);

            return [$payment, true];
        });
    }

    /** Each payment keeps a picture, so sending and withdrawing in a loop must not fill the disk. Call it under the supplier lock. */
    public static function assertFewToday(Supplier $locked): void
    {
        if (SubscriptionPayment::query()->where('supplier_id', $locked->id)->where('created_at', '>', now()->subDay())->count() >= self::DAILY_PAYMENTS) {
            throw new ApiException(429, 'RATE_LIMITED', 'You can send '.self::DAILY_PAYMENTS.' payments a day. Please try again tomorrow.');
        }
    }

    public function withdraw(Supplier $supplier, SubscriptionPayment $payment, User $user): SubscriptionPayment
    {
        return DB::transaction(function () use ($supplier, $payment, $user) {
            $this->lock($supplier);
            $payment = SubscriptionPayment::query()->whereKey($payment->getKey())->where('supplier_id', $supplier->id)->lockForUpdate()->firstOrFail();
            if ($payment->status !== PaymentStatus::Pending) {
                throw new ApiException(409, 'PAYMENT_NOT_PENDING', 'Only a payment that is still waiting can be withdrawn.');
            }
            PaymentFiles::deleteReceipt($payment);
            $payment->forceFill(['status' => PaymentStatus::Void, 'receipt_path' => null])->save();
            $this->closePendingSubscription($payment);
            $this->audit->record('payment.withdrawn', $user, $payment);

            return $payment;
        });
    }

    /** @param  ?string  $reference  what the admin read on the receipt; kept only when the supplier gave none */
    public function confirm(SubscriptionPayment $payment, User $admin, ?string $note = null, ?string $reference = null): SubscriptionPayment
    {
        // Before the transaction: read inside it, MySQL would answer later reads from before the lock.
        $payment->loadMissing('supplier');

        return DB::transaction(function () use ($payment, $admin, $note, $reference) {
            $locked = $this->lock($payment->supplier);
            $payment = SubscriptionPayment::query()->whereKey($payment->getKey())->lockForUpdate()->firstOrFail();
            if ($payment->status === PaymentStatus::Confirmed) {
                return $payment; // Confirming twice changes nothing (idempotent).
            }
            if ($payment->status !== PaymentStatus::Pending) {
                throw new ApiException(409, 'PAYMENT_NOT_PENDING', 'This payment is no longer waiting for confirmation.');
            }
            $payment->payer_reference ??= $reference;
            if ($payment->purpose === SubscriptionPayment::PURPOSE_WEEK) {
                $this->settle($payment, $admin, $note);
                $this->audit->record('payment.confirmed', $admin, $payment, reason: $note);
                $this->weeks->confirmed($payment, $locked);

                return $payment;
            }
            $subscription = SupplierSubscription::query()->whereKey($payment->supplier_subscription_id)->lockForUpdate()->firstOrFail();
            $current = self::current($locked);
            $now = now();

            $renewal = $subscription->isCurrent();
            if ($renewal) {
                // Renewal: the new period follows the current one (P4-5). After grace only our own check kept the plan on, so
                // the paid time starts now: a late check must not use it up.
                $end = $subscription->current_period_end ?? $now;
                $graceEnd = $subscription->grace_ends_at ?? $end->copy()->addDays(self::graceDays());
                $start = $graceEnd->isPast() || $this->periodEnd($end, $subscription->billing_interval)->isPast() ? $now : $end;
                $subscription->forceFill([
                    'status' => SubscriptionStatus::Active,
                    'current_period_end' => $this->periodEnd($start, $subscription->billing_interval),
                    'grace_ends_at' => null,
                    'cancel_at_period_end' => false,
                ])->save();
            } else {
                if ($current !== null && ! $current->is($subscription)) {
                    $current->forceFill(['status' => SubscriptionStatus::Cancelled, 'cancelled_at' => $now])->save();
                    $this->audit->record('subscription.replaced', $admin, $current, changes: ['by' => $subscription->ulid]);
                }
                // The plan is on at once and the paid period follows the time left, paid or given (BR-233).
                // shortcut: days left count in full on the new plan; decide again before a second paid plan is offered (BR-233).
                $start = $current?->current_period_end?->isFuture() ? $current->current_period_end : $now;
                $subscription->forceFill([
                    'status' => SubscriptionStatus::Active,
                    'started_at' => $subscription->started_at ?? $now,
                    'current_period_start' => $now,
                    'current_period_end' => $this->periodEnd($start, $subscription->billing_interval),
                    'grace_ends_at' => null,
                    'cancel_at_period_end' => false,
                    'cancelled_at' => null,
                    'expired_at' => null,
                ])->save();
            }

            $subscription->forceFill(['trial_reminders' => 0])->save();
            $payment->forceFill(['period_start' => $start->toDateString(), 'period_end' => $subscription->current_period_end->toDateString()]);
            $this->settle($payment, $admin, $note, $now);
            $this->planChanged($locked);
            $this->audit->record('payment.confirmed', $admin, $payment, reason: $note, changes: ['period_end' => $subscription->current_period_end->toIso8601String()]);
            $plan = $subscription->plan()->value('name');
            InAppNotice::toSupplier($locked, 'payment_confirmed', 'Payment confirmed', "Your {$plan} plan is active until {$subscription->current_period_end->timezone('Asia/Manila')->format('F j, Y')}.", 'plan');
            if (! $renewal) {
                $this->promo->leadBack($locked);
            }

            return $payment;
        });
    }

    /**
     * The payment is confirmed and its charge is in the ledger.
     *
     * @param  ?CarbonInterface  $at  the moment the plan starts from: endAfterTakeBack() compares the two
     */
    private function settle(SubscriptionPayment $payment, User $admin, ?string $note, ?CarbonInterface $at = null): void
    {
        $payment->forceFill(['status' => PaymentStatus::Confirmed, 'confirmed_by_user_id' => $admin->id, 'confirmed_at' => $at ?? now(), 'notes' => $note])->save();
        PaymentTransaction::query()->forceCreate([
            'subscription_payment_id' => $payment->id,
            'transaction_type' => PaymentTransactionType::Charge,
            'provider' => 'manual',
            'provider_reference' => $payment->payer_reference,
            'amount' => $payment->amount,
            'status' => 'succeeded',
            'occurred_at' => $payment->confirmed_at,
            'created_by_user_id' => $admin->id,
            'idempotency_key' => "confirm:{$payment->ulid}",
        ]);
    }

    public function reject(SubscriptionPayment $payment, User $admin, string $reason): SubscriptionPayment
    {
        return DB::transaction(function () use ($payment, $admin, $reason) {
            $locked = $this->lock($payment->supplier);
            $payment = SubscriptionPayment::query()->whereKey($payment->getKey())->lockForUpdate()->firstOrFail();
            if ($payment->status !== PaymentStatus::Pending) {
                throw new ApiException(409, 'PAYMENT_NOT_PENDING', 'This payment is no longer waiting for confirmation.');
            }
            $payment->forceFill(['status' => PaymentStatus::Failed, 'status_reason' => $reason, 'confirmed_by_user_id' => $admin->id])->save();
            $this->closePendingSubscription($payment);
            $this->audit->record('payment.rejected', $admin, $payment, reason: $reason);
            if ($payment->purpose === SubscriptionPayment::PURPOSE_WEEK) {
                InAppNotice::toSupplier($locked, 'payment_rejected', 'Payment not confirmed', "We could not confirm your payment for a featured week, so its place is free again. Reason: {$reason}", 'plan');

                return $payment;
            }
            $current = self::current($locked);
            // The plan may have been on only because this payment was waiting, so say how long is left to send another.
            $left = $current?->status === SubscriptionStatus::PastDue && $current->grace_ends_at?->isFuture()
                ? "Send a payment by {$current->grace_ends_at->timezone('Asia/Manila')->format('F j, Y')} to keep your plan. " : '';
            InAppNotice::toSupplier($locked, 'payment_rejected', 'Payment not confirmed', $left === '' ? "We could not confirm your payment: {$reason}" : "We could not confirm your payment. {$left}Reason: {$reason}", 'plan');

            return $payment;
        });
    }

    /**
     * When the plan would end if the time this payment bought were taken back: a past moment means at once. Null when
     * the plan has ended or when a later payment or extension follows, so its days are not at the end any more.
     */
    public static function endAfterTakeBack(SubscriptionPayment $payment): ?CarbonInterface
    {
        $end = self::periodEndBefore($payment);
        // Time from before the payment ran out meanwhile: its grace days count, as if the payment was never made.
        // A payment that started a plan has no such time: its days start at the confirmation.
        if ($end?->isPast() && $end->notEqualTo($payment->confirmed_at) && ! $payment->subscription->cancel_at_period_end) {
            return $end->copy()->addDays(self::graceDays());
        }

        return $end;
    }

    /** The end of the paid or given time from before this payment, or null as in endAfterTakeBack(). */
    private static function periodEndBefore(SubscriptionPayment $payment): ?CarbonInterface
    {
        $end = $payment->subscription?->current_period_end;
        if (! $payment->subscription?->isCurrent() || $end === null || $payment->period_start === null || $payment->period_end?->toDateString() !== $end->toDateString()) {
            return null;
        }

        return $end->copy()->setDateFrom($payment->period_start);
    }

    /**
     * Confirmed money minus refunds of the last 12 Manila months, newest first, and how much of it is from featured
     * weeks (WP-4.9). Not a tax document.
     *
     * @return array<int, array{month: string, paid: string, refunded: string, total: string, featured: string}>
     */
    public function monthlyIncome(): array
    {
        $first = now('Asia/Manila')->startOfMonth()->subMonths(11);
        $months = [];
        for ($i = 11; $i >= 0; $i--) {
            $months[$first->copy()->addMonths($i)->format('Y-m')] = ['charge' => 0, 'refund' => 0, 'featured' => 0];
        }
        // Grouped here and not in SQL: SQLite and MySQL differ in time zones.
        foreach (PaymentTransaction::query()->where('status', 'succeeded')->where('occurred_at', '>=', $first->copy()->utc())->with('payment:id,purpose')->lazyById() as $row) {
            $month = $row->occurred_at->timezone('Asia/Manila')->format('Y-m');
            if (isset($months[$month])) {
                $cents = self::cents((string) $row->amount);
                $months[$month][$row->transaction_type->value] += $cents;
                if ($row->payment->purpose === SubscriptionPayment::PURPOSE_WEEK) {
                    $months[$month]['featured'] += $row->transaction_type === PaymentTransactionType::Refund ? -$cents : $cents;
                }
            }
        }
        $money = fn (int $cents): string => number_format($cents / 100, 2, '.', '');

        return collect($months)->map(fn (array $sum, string $month) => [
            'month' => $month, 'paid' => $money($sum['charge']), 'refunded' => $money($sum['refund']), 'total' => $money($sum['charge'] - $sum['refund']), 'featured' => $money($sum['featured']),
        ])->values()->all();
    }

    /** Whole centavos, so no float rounding reaches the ledger. */
    private static function cents(string $value): int
    {
        return (int) round(((float) $value) * 100);
    }

    /**
     * Records money returned (§10.4). With $takeBack, a full refund of the latest payment also takes back the time it
     * bought, and the plan ends when nothing is left. Without it the plan stays as it is.
     */
    public function refund(SubscriptionPayment $payment, User $admin, string $amount, string $reason, string $key, bool $takeBack = false): SubscriptionPayment
    {
        $payment->loadMissing('supplier'); // as in confirm()

        return DB::transaction(function () use ($payment, $admin, $amount, $reason, $key, $takeBack) {
            $locked = $this->lock($payment->supplier);
            $payment = SubscriptionPayment::query()->whereKey($payment->getKey())->lockForUpdate()->firstOrFail();
            if (PaymentTransaction::query()->where('idempotency_key', "refund:{$key}")->exists()) {
                return $payment; // The same refund sent twice is recorded once.
            }
            if (! in_array($payment->status, [PaymentStatus::Confirmed, PaymentStatus::PartiallyRefunded], true)) {
                throw new ApiException(409, 'PAYMENT_NOT_REFUNDABLE', 'Only a confirmed payment can be refunded.');
            }
            $left = self::cents((string) $payment->amount) - self::cents((string) $payment->refunded_amount);
            $asked = self::cents($amount);
            if ($asked <= 0 || $asked > $left) {
                throw ValidationException::withMessages(['amount' => 'Refund between ₱0.01 and ₱'.($left % 100 === 0 ? number_format($left / 100) : number_format($left / 100, 2)).'.']);
            }
            $week = $payment->purpose === SubscriptionPayment::PURPOSE_WEEK;
            $subscription = $week ? null : SupplierSubscription::query()->whereKey($payment->supplier_subscription_id)->lockForUpdate()->firstOrFail();
            $ends = $takeBack ? self::endAfterTakeBack($payment->setRelation('subscription', $subscription)) : null;
            if ($takeBack && ($asked !== $left || $ends === null)) {
                throw ValidationException::withMessages(['take_back' => $asked !== $left
                    ? 'Time is taken back only with a refund of the full amount left.'
                    : 'The time of this payment cannot be taken back: the plan has ended, or later time follows it.']);
            }
            $refunded = self::cents((string) $payment->refunded_amount) + $asked;
            $amount = number_format($asked / 100, 2, '.', '');
            $payment->forceFill([
                'refunded_amount' => number_format($refunded / 100, 2, '.', ''),
                'refund_reason' => $reason,
                'status' => $refunded === self::cents((string) $payment->amount) ? PaymentStatus::Refunded : PaymentStatus::PartiallyRefunded,
            ])->save();
            PaymentTransaction::query()->forceCreate([
                'subscription_payment_id' => $payment->id,
                'transaction_type' => PaymentTransactionType::Refund,
                'provider' => 'manual',
                'amount' => $amount,
                'status' => 'succeeded',
                'occurred_at' => now(),
                'reason' => $reason,
                'created_by_user_id' => $admin->id,
                'idempotency_key' => "refund:{$key}",
            ]);
            $this->audit->record('payment.refunded', $admin, $payment, reason: $reason, changes: ['amount' => $amount] + ($ends === null ? [] : ['ends_at' => $ends->toIso8601String()]));
            $weekCancelled = $week && $this->weeks->refunded($payment, $admin, $reason);
            if ($ends?->isFuture()) {
                $end = self::periodEndBefore($payment);
                $subscription->forceFill(['current_period_end' => $end] + ($end->isPast() ? ['status' => SubscriptionStatus::PastDue, 'grace_ends_at' => $ends] : []))->save();
            } elseif ($ends !== null) {
                $this->expire($locked, $subscription, $admin, $reason);
            }
            if (! $locked->trashed()) {
                $sum = '₱'.($asked % 100 === 0 ? number_format($asked / 100) : number_format($asked / 100, 2));
                $effect = match (true) {
                    $weekCancelled => 'Your featured week is cancelled.',
                    $week => 'It is for your featured week.',
                    $ends === null => 'A refund does not end your plan by itself.',
                    $ends->isFuture() => "Your plan now ends on {$ends->timezone('Asia/Manila')->format('F j, Y')}.",
                    default => 'Your plan has ended.',
                };
                InAppNotice::toSupplier($locked, 'payment_refunded', 'Refund recorded', "foreventsPh recorded a refund of {$sum}. {$effect} Reason: {$reason}", 'plan');
            }

            return $payment;
        });
    }

    public function setCancelAtPeriodEnd(Supplier $supplier, User $user, bool $cancel): SupplierSubscription
    {
        return DB::transaction(function () use ($supplier, $user, $cancel) {
            $locked = $this->lock($supplier);
            $current = self::current($locked);
            if ($current === null || $current->isGranted()) {
                throw new ApiException(409, 'NO_PAID_SUBSCRIPTION', 'There is no paid plan to cancel.');
            }
            $current->forceFill(['cancel_at_period_end' => $cancel])->save();
            $this->audit->record($cancel ? 'subscription.cancel_requested' : 'subscription.resumed', $user, $current);

            return $current;
        });
    }

    public function extend(SupplierSubscription $subscription, User $admin, int $days, string $reason): SupplierSubscription
    {
        return DB::transaction(function () use ($subscription, $admin, $days, $reason) {
            $locked = $this->lock($subscription->supplier);
            $subscription = SupplierSubscription::query()->whereKey($subscription->getKey())->lockForUpdate()->firstOrFail();
            if (! $subscription->isCurrent()) {
                throw new ApiException(409, 'SUBSCRIPTION_NOT_CURRENT', 'Only a current subscription can be extended.');
            }
            $end = $subscription->current_period_end->copy()->addDays($days);
            $subscription->forceFill([
                'current_period_end' => $end,
                'status' => $end->isFuture() ? SubscriptionStatus::Active : $subscription->status,
                'grace_ends_at' => $end->isFuture() ? null : $subscription->grace_ends_at,
                'trial_reminders' => 0,
            ])->save();
            $this->audit->record('subscription.extended', $admin, $subscription, reason: $reason, changes: ['days' => $days]);
            $this->planChanged($locked);

            return $subscription;
        });
    }

    public function end(SupplierSubscription $subscription, User $admin, string $reason): SupplierSubscription
    {
        return DB::transaction(function () use ($subscription, $admin, $reason) {
            $locked = $this->lock($subscription->supplier);
            $subscription = SupplierSubscription::query()->whereKey($subscription->getKey())->lockForUpdate()->firstOrFail();
            if (! $subscription->isCurrent()) {
                throw new ApiException(409, 'SUBSCRIPTION_NOT_CURRENT', 'This subscription has already ended.');
            }
            $this->expire($locked, $subscription, $admin, $reason);
            InAppNotice::toSupplier($locked, 'subscription_ended', 'Your plan ended', self::BACK_ON_FREE, 'plan');

            return $subscription;
        });
    }

    private function expire(Supplier $locked, SupplierSubscription $subscription, User $admin, string $reason): void
    {
        $subscription->forceFill(['status' => SubscriptionStatus::Expired, 'expired_at' => now()])->save();
        $this->audit->record('subscription.ended', $admin, $subscription, reason: $reason);
        $this->planChanged($locked);
    }

    /** Admin comp plan (§10.4 "Admin adjustment"): no payment, audited, ends without a grace period. */
    public function grant(Supplier $supplier, SubscriptionPlan $plan, User $admin, int $days, string $reason): SupplierSubscription
    {
        return DB::transaction(function () use ($supplier, $plan, $admin, $days, $reason) {
            $locked = $this->lock($supplier);
            $this->assertGivable($plan);
            if (self::current($locked) !== null) {
                throw new ApiException(409, 'SUBSCRIPTION_EXISTS', 'This business already has a plan. Extend or end it first.');
            }
            $subscription = $this->give($locked, $plan, $admin, now()->addDays($days));
            $this->audit->record('subscription.granted', $admin, $subscription, reason: $reason, changes: ['plan' => $plan->code, 'days' => $days]);
            $this->planChanged($locked);
            InAppNotice::toSupplier($locked, 'subscription_granted', "{$plan->name} plan added", "foreventsPh gave your business the {$plan->name} plan for {$days} days.", 'plan');
            $this->promo->leadBack($locked);

            return $subscription;
        });
    }

    /**
     * Moves a business to another paid plan at once, until the same end date and without payment. The old row stays
     * as it was sold, so its payments keep their plan. A business that paid stays a paying one: the new plan has its own
     * price, so the period ends with grace and can be renewed. A given plan stays given and ends without grace.
     */
    public function change(SupplierSubscription $subscription, SubscriptionPlan $plan, User $admin, string $reason): SupplierSubscription
    {
        return DB::transaction(function () use ($subscription, $plan, $admin, $reason) {
            $locked = $this->lock($subscription->supplier);
            $old = SupplierSubscription::query()->whereKey($subscription->getKey())->lockForUpdate()->firstOrFail();
            $this->assertGivable($plan);
            if ($old->subscription_plan_id === $plan->id) {
                throw ValidationException::withMessages(['plan_code' => 'The business already has this plan.']);
            }
            if (! $old->isCurrent()) {
                throw new ApiException(409, 'SUBSCRIPTION_NOT_CURRENT', 'This subscription has already ended.');
            }
            if (! $old->current_period_end->isFuture()) {
                throw new ApiException(409, 'SUBSCRIPTION_PAST_DUE', 'The paid period is over. Extend it first, then change the plan.');
            }
            // Confirming that payment later would switch the plan again.
            if ($locked->subscriptions()->whereHas('payments', fn ($q) => $q->where('status', PaymentStatus::Pending))->exists()) {
                throw new ApiException(409, 'PAYMENT_PENDING', 'This business has a payment waiting. Confirm or reject it first.');
            }
            $price = $old->billing_interval === BillingInterval::Annual ? $plan->price_annual : $plan->price_monthly;
            if (! $old->isGranted() && (float) $price <= 0) {
                $period = $old->billing_interval === BillingInterval::Annual ? 'year' : 'month';
                throw ValidationException::withMessages(['plan_code' => "This business pays by the {$period}, and {$plan->name} has no price per {$period}. Add that price to the plan first."]);
            }
            $old->forceFill(['status' => SubscriptionStatus::Cancelled, 'cancelled_at' => now()])->save();
            $new = $this->give($locked, $plan, $admin, $old->current_period_end);
            if (! $old->isGranted()) {
                $new->forceFill(['billing_interval' => $old->billing_interval, 'price_amount' => $price, 'granted_by_user_id' => null, 'cancel_at_period_end' => $old->cancel_at_period_end])->save();
            }
            $this->audit->record('subscription.replaced', $admin, $old, reason: $reason, changes: ['by' => $new->ulid, 'plan' => $plan->code]);
            $this->planChanged($locked);
            InAppNotice::toSupplier($locked, 'subscription_granted', "Your plan is now {$plan->name}", "foreventsPh changed your plan to {$plan->name} until {$new->current_period_end->timezone('Asia/Manila')->format('F j, Y')}. Photos and service areas over its limits are hidden, not deleted.", 'plan');
            $this->promo->leadBack($locked);

            return $new;
        });
    }

    private function assertGivable(SubscriptionPlan $plan): void
    {
        if ($plan->is_default || ! $plan->is_active) {
            throw ValidationException::withMessages(['plan_code' => 'Choose an active paid plan.']);
        }
    }

    private function give(Supplier $locked, SubscriptionPlan $plan, ?User $admin, CarbonInterface $until, ?User $trialOf = null): SupplierSubscription
    {
        $now = now();

        return SupplierSubscription::query()->forceCreate([
            'supplier_id' => $locked->id,
            'subscription_plan_id' => $plan->id,
            'status' => SubscriptionStatus::Active,
            'billing_interval' => BillingInterval::Monthly,
            'price_amount' => 0,
            'started_at' => $now,
            'current_period_start' => $now,
            'current_period_end' => $until,
            'granted_by_user_id' => $admin?->id,
            'trial_user_id' => $trialOf?->id,
        ]);
    }

    /** How many rows the last advance() could not finish; they are tried again in the next hour. */
    public int $failures = 0;

    /** One broken row must not keep the others waiting. */
    private function each(Closure $row): int
    {
        try {
            return (int) $row();
        } catch (Throwable $e) {
            report($e);
            $this->failures++;

            return 0;
        }
    }

    /** Hourly (§10.4): period end → past_due with grace, or cancelled/expired; grace end → expired. */
    public function advance(?CarbonInterface $now = null): int
    {
        $now ??= now();
        $this->failures = 0;
        $this->remindTrials($now);
        $this->remindRenewals($now);
        $changed = 0;
        $due = SupplierSubscription::query()
            ->where(fn ($q) => $q->where('status', SubscriptionStatus::Active)->where('current_period_end', '<=', $now))
            ->orWhere(fn ($q) => $q->where('status', SubscriptionStatus::PastDue)->where('grace_ends_at', '<=', $now))
            ->pluck('id');
        foreach ($due as $id) {
            $changed += $this->each(fn () => DB::transaction(function () use ($id, $now) {
                $subscription = SupplierSubscription::query()->findOrFail($id);
                $locked = $this->lock($subscription->supplier);
                $subscription = SupplierSubscription::query()->whereKey($id)->lockForUpdate()->firstOrFail();
                $grace = self::graceDays();
                $held = $subscription->heldByPayment($subscription->grace_ends_at ?? $subscription->current_period_end->copy()->addDays($grace));
                if ($subscription->status === SubscriptionStatus::Active && $subscription->current_period_end <= $now) {
                    if ($subscription->cancel_at_period_end) {
                        $subscription->forceFill(['status' => SubscriptionStatus::Cancelled, 'cancelled_at' => $now])->save();
                    } elseif ($subscription->isGranted() || ($grace === 0 && ! $held)) {
                        $subscription->forceFill(['status' => SubscriptionStatus::Expired, 'expired_at' => $now])->save();
                    } else {
                        $subscription->forceFill(['status' => SubscriptionStatus::PastDue, 'grace_ends_at' => $subscription->current_period_end->copy()->addDays($grace)])->save();
                        $this->audit->record('subscription.past_due', null, $subscription);
                        // Checkout refuses a plan that is off sale, and every plan while payments are closed: do not ask for it.
                        $payable = self::paymentInstructions() !== '';
                        $renewable = $payable && $subscription->plan->is_active && $subscription->plan->is_public;
                        $ends = $subscription->grace_ends_at->timezone('Asia/Manila')->format('F j, Y');
                        InAppNotice::toSupplier(
                            $locked,
                            'subscription_past_due',
                            $held ? 'We are checking your payment' : ($renewable ? 'Your plan needs renewal' : 'Your plan is ending'),
                            match (true) {
                                $held => 'Your paid period is over, but your plan stays on until foreventsPh has checked the payment you sent.',
                                $renewable => "Renew by {$ends} to keep your plan. After that your business moves to the Free plan.",
                                $payable => "This plan is no longer on sale. On {$ends} your business moves to the Free plan, or choose another plan before then.",
                                default => "Payments are not open right now. On {$ends} your business moves to the Free plan.",
                            },
                            'plan',
                        );

                        return 1;
                    }
                } elseif ($subscription->status === SubscriptionStatus::PastDue && $subscription->grace_ends_at <= $now && ! $held) {
                    $subscription->forceFill(['status' => SubscriptionStatus::Expired, 'expired_at' => $now])->save();
                } else {
                    return 0;
                }
                $this->audit->record("subscription.{$subscription->status->value}", null, $subscription);
                $this->planChanged($locked);
                InAppNotice::toSupplier($locked, 'subscription_ended', $subscription->isTrial() ? 'Your free trial ended' : 'Your plan ended', self::BACK_ON_FREE, 'plan');

                return 1;
            }));
        }

        return $changed;
    }

    /** Three days before a trial ends and on its last day, each once (WP-4.8). */
    private function remindTrials(CarbonInterface $now): void
    {
        $soon = SupplierSubscription::query()->where('status', SubscriptionStatus::Active)->whereNotNull('trial_user_id')
            ->where('trial_reminders', '<', 2)->where('current_period_end', '>', $now)->where('current_period_end', '<=', $now->copy()->addDays(3));
        foreach ($soon->clone()->pluck('id') as $id) {
            $this->each(fn () => DB::transaction(function () use ($soon, $id, $now) {
                $trial = $soon->clone()->whereKey($id)->lockForUpdate()->with(['plan', 'supplier'])->first();
                // A late run skips the first notice instead of sending both at once.
                $stage = $trial?->current_period_end <= $now->copy()->addDay() ? 2 : 1;
                if ($trial === null || $trial->trial_reminders >= $stage || $trial->supplier->trashed()) {
                    return;
                }
                $trial->forceFill(['trial_reminders' => $stage])->save();
                $end = $trial->current_period_end->timezone('Asia/Manila');
                InAppNotice::toSupplier($trial->supplier, 'trial_ending', "Your free trial of {$trial->plan->name} ends ".($stage === 2 ? 'soon' : 'in 3 days'),
                    "It ends on {$end->format('F j, Y')} at {$end->format('g:i A')}. Then your business is on the Free plan. Nothing is deleted, and you lose no days if you pay before then.", 'plan');
            }));
        }
    }

    /** Seven days before a paid period ends and on its last day, each once, also by email. Not while a payment waits or after a cancellation. */
    private function remindRenewals(CarbonInterface $now): void
    {
        $soon = SupplierSubscription::query()->where('status', SubscriptionStatus::Active)->whereNull('trial_user_id')->whereNull('granted_by_user_id')
            ->where('cancel_at_period_end', false)->whereDoesntHave('payments', fn ($q) => $q->where('status', PaymentStatus::Pending))
            ->where('trial_reminders', '<', 2)->where('current_period_end', '>', $now)->where('current_period_end', '<=', $now->copy()->addDays(7));
        foreach ($soon->clone()->pluck('id') as $id) {
            $this->each(fn () => DB::transaction(function () use ($soon, $id, $now) {
                $paid = $soon->clone()->whereKey($id)->lockForUpdate()->with(['plan', 'supplier'])->first();
                $stage = $paid?->current_period_end <= $now->copy()->addDay() ? 2 : 1;
                if ($paid === null || $paid->trial_reminders >= $stage || $paid->supplier->trashed()) {
                    return;
                }
                $paid->forceFill(['trial_reminders' => $stage])->save();
                $end = $paid->current_period_end->timezone('Asia/Manila')->format('F j, Y');
                $renewable = self::paymentInstructions() !== '' && $paid->plan->is_active && $paid->plan->is_public;
                InAppNotice::toSupplier($paid->supplier, 'subscription_ending', "Your {$paid->plan->name} plan ends ".($stage === 2 ? 'soon' : 'in a few days'),
                    "The paid period ends on {$end}. ".($renewable ? 'Send the next payment before then to keep your plan. You lose no days by paying early.' : 'This plan cannot be renewed right now. Nothing is deleted when it ends.'), 'plan');
            }));
        }
    }

    private function closePendingSubscription(SubscriptionPayment $payment): void
    {
        SupplierSubscription::query()->whereKey($payment->supplier_subscription_id)
            ->where('status', SubscriptionStatus::PendingPayment)
            ->update(['status' => SubscriptionStatus::Cancelled, 'cancelled_at' => now()]);
    }

    private function planChanged(Supplier $locked): void
    {
        $this->entitlements->flush();
        $this->portfolio->applyPhotoCap($locked);
        $locked->applyServiceAreaCap($this->entitlements->limit($locked, 'service_areas.max'));
    }

    private function periodEnd(CarbonInterface $start, BillingInterval $interval): CarbonInterface
    {
        return $interval === BillingInterval::Annual ? $start->copy()->addYearNoOverflow() : $start->copy()->addMonthNoOverflow();
    }

    private function lock(Supplier $supplier): Supplier
    {
        // withTrashed: an admin may still refund a payment of a deleted business.
        return Supplier::query()->withTrashed()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
    }
}
