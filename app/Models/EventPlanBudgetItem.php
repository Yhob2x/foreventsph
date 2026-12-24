<?php

namespace App\Models;

use App\Enums\EventPlanPaymentStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One budget line. Actual amounts, payment status and quote notes are for the owner and editors only, and never published. */
class EventPlanBudgetItem extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'planned_amount' => 'decimal:2',
            'quoted_amount' => 'decimal:2',
            'actual_amount' => 'decimal:2',
            'payment_status' => EventPlanPaymentStatus::class,
        ];
    }

    /** @return BelongsTo<EventPlan, $this> */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(EventPlan::class, 'event_plan_id');
    }

    /** @return BelongsTo<SupplierCategory, $this> */
    public function supplierCategory(): BelongsTo
    {
        return $this->belongsTo(SupplierCategory::class);
    }
}
