<?php

namespace App\Models;

use App\Enums\EventPlanGuestReply;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A guest or family on the private guest list of a plan. Never published, copied or named in a notice or activity line. */
class EventPlanGuest extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return ['reply' => EventPlanGuestReply::class, 'seats' => 'integer', 'attended_at' => 'datetime'];
    }

    /** @return BelongsTo<EventPlan, $this> */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(EventPlan::class, 'event_plan_id');
    }
}
