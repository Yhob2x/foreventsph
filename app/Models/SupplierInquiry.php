<?php

namespace App\Models;

use App\Enums\InquiryOutcome;
use App\Enums\InquiryStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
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
            'budget' => 'decimal:2',
            'status' => InquiryStatus::class,
            'outcome' => InquiryOutcome::class,
            'contact_verified_at' => 'datetime',
            'viewed_at' => 'datetime',
            'responded_at' => 'datetime',
            'closed_at' => 'datetime',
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
