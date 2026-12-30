<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * A payment for a subscription period (WP-4.2) or a featured week (WP-4.9, no subscription). Manual (OD-06): the supplier sends the receipt (WP-4.10) and
 * may add its reference, an admin confirms or rejects it. `notes` are admin only. Never deleted.
 */
class SubscriptionPayment extends Model
{
    use HasPublicUlid;

    public const PURPOSE_PLAN = 'subscription';

    /** Allowed between the letters and digits of a payer reference, and left out when references are compared. */
    public const REFERENCE_SEPARATORS = [' ', '-', '.', '/', '#', ':', '_'];

    /** Optional: the receipt is the proof (WP-4.10). At least four letters or digits, and plain characters only: a look-alike space or dash would hide that a reference was used before. */
    public const REFERENCE_RULES = ['bail', 'nullable', 'string', 'min:4', 'max:100', 'regex:~^(?:[ \\-./#:_]*[A-Za-z0-9]){4}[A-Za-z0-9 \\-./#:_]*$~D'];

    public const REFERENCE_MESSAGES = ['payer_reference.regex' => 'Enter the reference number of the receipt: at least 4 letters or numbers, without other signs than spaces and hyphens.'];

    /** Text copied from a receipt can bring tabs, line breaks and special spaces. */
    public static function withPlainSpaces(mixed $reference): mixed
    {
        return is_string($reference) ? preg_replace('/\s+/u', ' ', $reference) : $reference;
    }

    public const PURPOSE_WEEK = 'featured_week';

    /** The database default, so a just-created payment answers it. */
    protected $attributes = ['purpose' => self::PURPOSE_PLAN];

    protected function casts(): array
    {
        return [
            'status' => PaymentStatus::class,
            'method' => PaymentMethod::class,
            'amount' => 'decimal:2',
            'refunded_amount' => 'decimal:2',
            'period_start' => 'date',
            'period_end' => 'date',
            'confirmed_at' => 'datetime',
        ];
    }

    /** Featured weeks whose supplier asked its money back and that did not start. @param Builder<SubscriptionPayment> $query */
    public function scopeRefundAsked(Builder $query): void
    {
        $query->whereIn('status', [PaymentStatus::Confirmed, PaymentStatus::PartiallyRefunded])
            ->whereHas('placement', fn ($q) => $q->whereNotNull('refund_requested_at')->where(fn ($q) => $q->whereNull('booked_at')->orWhere('starts_at', '>', now())));
    }

    /** @return BelongsTo<SupplierSubscription, $this> */
    public function subscription(): BelongsTo
    {
        return $this->belongsTo(SupplierSubscription::class, 'supplier_subscription_id');
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class)->withTrashed(); // Billing history outlives a deleted business.
    }

    /** The featured week it pays for (WP-4.9). @return HasOne<FeaturedPlacement, $this> */
    public function placement(): HasOne
    {
        return $this->hasOne(FeaturedPlacement::class)->chaperone('payment');
    }

    /** @return HasMany<PaymentTransaction, $this> */
    public function transactions(): HasMany
    {
        return $this->hasMany(PaymentTransaction::class);
    }
}
