<?php

namespace App\Models;

use App\Enums\EventPlanRole;
use App\Enums\EventPlanSetting;
use App\Models\Concerns\HasPublicUlid;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A customer's private event plan (WP-6.1, ADR-0008). Only its owner and accepted members may open it; others get
 * a 404 (EventPlanPolicy). The public only ever sees a published snapshot (EventPlanTemplate).
 */
class EventPlan extends Model
{
    use HasPublicUlid, SoftDeletes;

    protected function casts(): array
    {
        return [
            'event_date' => 'date',
            'is_date_confirmed' => 'boolean',
            'guest_count' => 'integer',
            'budget_total' => 'decimal:2',
            'is_budget_flexible' => 'boolean',
            'setting' => EventPlanSetting::class,
            'colors' => 'array',
        ];
    }

    /** Plans this user owns or was let into. */
    public function scopeVisibleTo(Builder $query, User $user): void
    {
        $query->where(fn (Builder $q) => $q->where('owner_user_id', $user->id)
            ->orWhereHas('members', fn (Builder $m) => $m->where('user_id', $user->id)));
    }

    public function roleOf(User $user): ?EventPlanRole
    {
        if ($this->owner_user_id === $user->id) {
            return EventPlanRole::Owner;
        }

        return $this->relationLoaded('members')
            ? $this->members->firstWhere('user_id', $user->id)?->role
            : $this->members()->where('user_id', $user->id)->first()?->role;
    }

    /**
     * The calendar date N days before the event; null without an event date. Something that should have started already
     * is due in a week, or on the event if that is sooner, so a new plan does not begin with a list of overdue tasks.
     */
    public function dateBefore(?int $days, CarbonInterface $today): ?string
    {
        if ($days === null || $this->event_date === null) {
            return null;
        }

        $date = $this->event_date->copy()->subDays($days)->toDateString();

        return $date >= $today->toDateString() ? $date : min($today->copy()->addDays(7)->toDateString(), $this->event_date->toDateString());
    }

    /** @return BelongsTo<User, $this> */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_user_id')->withTrashed();
    }

    /** @return BelongsTo<EventType, $this> */
    public function eventType(): BelongsTo
    {
        return $this->belongsTo(EventType::class);
    }

    /** @return BelongsTo<Location, $this> */
    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    /** Accepted members and pending invites. @return HasMany<EventPlanMember, $this> */
    public function members(): HasMany
    {
        return $this->hasMany(EventPlanMember::class)->orderBy('id');
    }

    /** @return HasMany<EventPlanTask, $this> */
    public function tasks(): HasMany
    {
        return $this->hasMany(EventPlanTask::class)->orderBy('sort_order')->orderBy('id');
    }

    /** @return HasMany<EventPlanBudgetItem, $this> */
    public function budgetItems(): HasMany
    {
        return $this->hasMany(EventPlanBudgetItem::class)->orderBy('sort_order')->orderBy('id');
    }

    /** @return HasMany<EventPlanMilestone, $this> */
    public function milestones(): HasMany
    {
        return $this->hasMany(EventPlanMilestone::class)->orderByRaw('due_date IS NULL')->orderBy('due_date')->orderBy('sort_order')->orderBy('id');
    }

    /** The program of the event day, by time. @return HasMany<EventPlanRunSheetItem, $this> */
    public function runSheetItems(): HasMany
    {
        return $this->hasMany(EventPlanRunSheetItem::class)->orderBy('is_next_day')->orderBy('starts_at')->orderBy('sort_order')->orderBy('id');
    }

    /** What the planners wrote down as paid, the latest first. @return HasMany<EventPlanPayment, $this> */
    public function payments(): HasMany
    {
        return $this->hasMany(EventPlanPayment::class)->orderByDesc('paid_on')->orderByDesc('id');
    }

    /** The private guest list, by name. @return HasMany<EventPlanGuest, $this> */
    public function guests(): HasMany
    {
        return $this->hasMany(EventPlanGuest::class)->orderBy('name')->orderBy('id');
    }

    /** @return HasMany<EventPlanSupplier, $this> */
    public function planSuppliers(): HasMany
    {
        return $this->hasMany(EventPlanSupplier::class)->orderBy('id');
    }

    /** @return HasMany<EventPlanInspiration, $this> */
    public function inspirations(): HasMany
    {
        return $this->hasMany(EventPlanInspiration::class)->orderBy('sort_order')->orderBy('id');
    }

    /** @return HasMany<EventPlanActivity, $this> */
    public function activities(): HasMany
    {
        return $this->hasMany(EventPlanActivity::class)->orderByDesc('id');
    }

    /** Inquiries sent from this plan. @return HasMany<SupplierInquiry, $this> */
    public function inquiries(): HasMany
    {
        return $this->hasMany(SupplierInquiry::class);
    }

    /** The published side of this plan. @return HasOne<EventPlanTemplate, $this> */
    public function template(): HasOne
    {
        return $this->hasOne(EventPlanTemplate::class);
    }

    /** The published plan this one was copied from, while it exists. @return BelongsTo<EventPlanTemplate, $this> */
    public function sourceTemplate(): BelongsTo
    {
        return $this->belongsTo(EventPlanTemplate::class, 'source_template_id');
    }
}
