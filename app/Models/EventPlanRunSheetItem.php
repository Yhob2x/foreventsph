<?php

namespace App\Models;

use App\Enums\EventPlanRunSheetStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One entry of the program on the event day. Only its time and title can become public, in a published plan. */
class EventPlanRunSheetItem extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return ['is_next_day' => 'boolean', 'status' => EventPlanRunSheetStatus::class];
    }

    /** "14:30:00" as "14:30". */
    public static function clock(?string $time): ?string
    {
        return $time === null ? null : substr($time, 0, 5);
    }

    /** @return BelongsTo<EventPlan, $this> */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(EventPlan::class, 'event_plan_id');
    }
}
