<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** The starter lists of one event type as an admin wrote them; read through EventPlanStarter. */
class EventPlanStarterList extends Model
{
    protected $table = 'event_plan_starters';

    protected function casts(): array
    {
        return ['content' => 'array'];
    }

    /** @return BelongsTo<EventType, $this> */
    public function eventType(): BelongsTo
    {
        return $this->belongsTo(EventType::class);
    }

    /** @return BelongsTo<User, $this> */
    public function editor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by_user_id')->withTrashed();
    }
}
