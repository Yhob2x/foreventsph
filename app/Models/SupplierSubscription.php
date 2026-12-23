<?php

namespace App\Models;

use App\Enums\SubscriptionStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A supplier's paid plan and how long it lasts. Changed only by SubscriptionService, never by mass assignment. */
class SupplierSubscription extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'status' => SubscriptionStatus::class,
            'current_period_start' => 'datetime',
            'current_period_end' => 'datetime',
            'grace_ends_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }

    /**
     * Still gives its plan's features (BR-223, BR-227 to BR-229). The dates decide, so a subscription nobody
     * marked as expired still stops on time.
     */
    public function scopeEntitled(Builder $query): void
    {
        $query->where(fn (Builder $q) => $q
            ->where(fn (Builder $paid) => $paid->whereIn('status', [SubscriptionStatus::Active, SubscriptionStatus::Cancelled])->where('current_period_end', '>', now()))
            ->orWhere(fn (Builder $grace) => $grace->where('status', SubscriptionStatus::PastDue)->where('grace_ends_at', '>', now())));
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<SubscriptionPlan, $this> */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(SubscriptionPlan::class, 'subscription_plan_id');
    }
}
