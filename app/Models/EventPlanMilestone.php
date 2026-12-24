<?php

namespace App\Models;

use App\Enums\EventPlanMilestoneKind;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One date on the plan's timeline. Estimated until someone confirms it. */
class EventPlanMilestone extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'kind' => EventPlanMilestoneKind::class,
            'due_date' => 'date',
            'days_before' => 'integer',
            'is_confirmed' => 'boolean',
            'completed_at' => 'datetime',
            'reminded_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<EventPlan, $this> */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(EventPlan::class, 'event_plan_id');
    }
}
