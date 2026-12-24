<?php

namespace App\Models;

use App\Enums\EventPlanVersionStatus;
use App\Enums\EventPlanVisibility;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One published snapshot. Never changed after it is written, except for its review state. */
class EventPlanTemplateVersion extends Model
{
    protected function casts(): array
    {
        return [
            'version' => 'integer',
            'visibility' => EventPlanVisibility::class,
            'status' => EventPlanVersionStatus::class,
            'snapshot' => 'array',
            'consented_at' => 'datetime',
            'reviewed_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<EventPlanTemplate, $this> */
    public function template(): BelongsTo
    {
        return $this->belongsTo(EventPlanTemplate::class, 'event_plan_template_id');
    }

    /** @return BelongsTo<User, $this> */
    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by_user_id')->withTrashed();
    }
}
