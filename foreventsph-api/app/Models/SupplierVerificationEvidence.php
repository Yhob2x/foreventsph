<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Proof of business activity only. Accepted evidence types are pending owner decision OD-02;
 * personal government IDs (including PhilSys) are never accepted.
 */
class SupplierVerificationEvidence extends Model
{
    protected $table = 'supplier_verification_evidence';

    /** @return BelongsTo<SupplierVerification, $this> */
    public function verification(): BelongsTo
    {
        return $this->belongsTo(SupplierVerification::class, 'supplier_verification_id');
    }

    /** @return BelongsTo<MediaAsset, $this> */
    public function mediaAsset(): BelongsTo
    {
        return $this->belongsTo(MediaAsset::class);
    }
}
