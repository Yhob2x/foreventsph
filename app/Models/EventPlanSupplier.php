<?php

namespace App\Models;

use App\Enums\EventPlanSupplierStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A reference to an existing supplier with the planners' own status and notes. Never a booking. */
class EventPlanSupplier extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'status' => EventPlanSupplierStatus::class,
            'is_from_copy' => 'boolean',
        ];
    }

    /** @return BelongsTo<EventPlan, $this> */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(EventPlan::class, 'event_plan_id');
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class)->withTrashed();
    }

    /** The business name, or null for a copied one that is not public now: whoever copied the plan never saw it. */
    public function knownName(): ?string
    {
        return $this->is_from_copy && ! Supplier::query()->publiclyEligible()->whereKey($this->supplier_id)->exists() ? null : $this->supplier?->name;
    }

    /** @return BelongsTo<SupplierCategory, $this> */
    public function supplierCategory(): BelongsTo
    {
        return $this->belongsTo(SupplierCategory::class);
    }
}
