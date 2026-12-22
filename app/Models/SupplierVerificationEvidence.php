<?php

namespace App\Models;

use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Proof of business activity only, under approved OD-02: flexible evidence reviewed manually by an administrator.
 * Personal government IDs (including PhilSys) are not required or accepted.
 */
class SupplierVerificationEvidence extends Model
{
    use HasPublicUlid;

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
