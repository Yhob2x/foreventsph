<?php

namespace App\Models;

use App\Enums\EventPlanRole;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Someone let into a plan, or a pending invite while `user_id` is null. Only the link token's hash is stored. */
class EventPlanMember extends Model
{
    use HasPublicUlid;

    protected $hidden = ['token_hash', 'email'];

    protected function casts(): array
    {
        return [
            'role' => EventPlanRole::class,
            'expires_at' => 'datetime',
            'accepted_at' => 'datetime',
        ];
    }

    public function scopeAccepted(Builder $query): void
    {
        $query->whereNotNull('user_id');
    }

    public function isPending(): bool
    {
        return $this->user_id === null && $this->expires_at !== null && $this->expires_at->isFuture();
    }

    /** @return BelongsTo<EventPlan, $this> */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(EventPlan::class, 'event_plan_id');
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
