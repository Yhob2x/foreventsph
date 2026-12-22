<?php

namespace App\Models;

use App\Enums\VerificationStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Verification history. Decisions are made by the verification service (audited, invariant I-02).
 */
class SupplierVerification extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'status' => VerificationStatus::class,
            'submitted_at' => 'datetime',
            'reviewed_at' => 'datetime',
            'evidence_purge_after' => 'date',
            'is_disputed' => 'boolean',
        ];
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return HasMany<SupplierVerificationEvidence, $this> */
    public function evidence(): HasMany
    {
        return $this->hasMany(SupplierVerificationEvidence::class);
    }
}
