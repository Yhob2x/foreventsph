<?php

namespace App\Models;

use App\Enums\LeadMatchReason;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One candidate considered for one requested category (WP-3.2, BR-156). Written only by LeadMatchingService
 * (upsert, so re-runs stay idempotent). Admins only; never shown to suppliers or customers.
 * Retention follows the request (cascade on delete).
 */
class LeadMatch extends Model
{
    protected function casts(): array
    {
        return [
            'is_selected' => 'boolean',
            'exclusion_reason' => LeadMatchReason::class,
            'criteria' => 'array',
            'matched_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<SupplierCategory, $this> */
    public function category(): BelongsTo
    {
        return $this->belongsTo(SupplierCategory::class, 'supplier_category_id');
    }
}
