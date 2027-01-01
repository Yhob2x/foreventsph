<?php

namespace App\Models;

use App\Casts\ClockTime;
use App\Enums\InquiryMessageSender;
use App\Enums\InquiryOutcome;
use App\Enums\InquiryStatus;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Direct inquiry to one supplier. Contact and event data are private personal data
 * (RA 10173): only the addressed supplier and the sender may see them.
 */
class SupplierInquiry extends Model
{
    use HasPublicUlid, SoftDeletes;

    protected $hidden = ['ip_hash'];

    protected function casts(): array
    {
        return [
            'event_date' => 'date',
            'event_time' => ClockTime::class,
            'budget' => 'decimal:2',
            'status' => InquiryStatus::class,
            'outcome' => InquiryOutcome::class,
            'contact_verified_at' => 'datetime',
            'viewed_at' => 'datetime',
            'responded_at' => 'datetime',
            'closed_at' => 'datetime',
            'outcome_reminded_at' => 'datetime',
            'reply_reminded_at' => 'datetime',
            'consent_given_at' => 'datetime',
            'is_spam_flagged' => 'boolean',
            'anonymized_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /**
     * The signed-in customer who sent it; null for guests and purged accounts.
     *
     * @return BelongsTo<User, $this>
     */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'customer_user_id');
    }

    /** The plan it was sent from, or that was started from it. @return BelongsTo<EventPlan, $this> */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(EventPlan::class, 'event_plan_id');
    }

    /** The package the customer asked about. @return BelongsTo<SupplierPackage, $this> */
    public function package(): BelongsTo
    {
        return $this->belongsTo(SupplierPackage::class, 'supplier_package_id')->withTrashed();
    }

    /** @return HasMany<InquiryMessage, $this> */
    public function messages(): HasMany
    {
        return $this->hasMany(InquiryMessage::class);
    }

    /**
     * Whether either side may still write (WP-2.6): never for guests, closed or spam-flagged inquiries, or
     * when one side is gone (customer account not active, supplier suspended or deleted).
     */
    public function acceptsMessages(): bool
    {
        return $this->status !== InquiryStatus::Closed
            && ! $this->is_spam_flagged
            && $this->customer?->status === UserStatus::Active
            && $this->supplier !== null
            && ! $this->supplier->trashed()
            && $this->supplier->status !== SupplierStatus::Suspended;
    }

    /** Loads what threadSummary() needs, counting unread messages for the side that reads the list. */
    public function scopeWithThread(Builder $query, InquiryMessageSender $reader): void
    {
        $query->with('customer')->withCount([
            'messages as thread_total',
            'messages as thread_unread' => fn (Builder $q) => $q->where('sender_role', $reader->other())->whereNull('read_at'),
        ]);
    }

    /** @return array{total: int, unread: int, can_send: bool}|null null when there is no thread (guest inquiry) */
    public function threadSummary(): ?array
    {
        if ($this->customer_user_id === null && $this->thread_total === 0) {
            return null;
        }

        return ['total' => $this->thread_total, 'unread' => $this->thread_unread, 'can_send' => $this->acceptsMessages()];
    }

    /** @return BelongsTo<ConsentText, $this> */
    public function consentText(): BelongsTo
    {
        return $this->belongsTo(ConsentText::class);
    }

    /** @return BelongsTo<EventType, $this> */
    public function eventType(): BelongsTo
    {
        return $this->belongsTo(EventType::class);
    }

    /** @return BelongsTo<Location, $this> */
    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }
}
