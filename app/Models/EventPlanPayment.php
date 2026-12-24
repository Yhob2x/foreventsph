<?php

namespace App\Models;

use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A payment the planners wrote down for themselves. foreventsPh neither handles nor checks it; it is never published. */
class EventPlanPayment extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'paid_on' => 'date'];
    }

    /** @return BelongsTo<EventPlan, $this> */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(EventPlan::class, 'event_plan_id');
    }

    /** @return BelongsTo<EventPlanBudgetItem, $this> */
    public function budgetItem(): BelongsTo
    {
        return $this->belongsTo(EventPlanBudgetItem::class, 'event_plan_budget_item_id');
    }
}
