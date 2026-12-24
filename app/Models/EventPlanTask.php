<?php

namespace App\Models;

use App\Enums\EventPlanTaskPriority;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One checklist entry of a plan. */
class EventPlanTask extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'priority' => EventPlanTaskPriority::class,
            'due_date' => 'date',
            'days_before' => 'integer',
            'completed_at' => 'datetime',
            'reminded_at' => 'datetime',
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

    /** @return BelongsTo<User, $this> */
    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_user_id');
    }
}
