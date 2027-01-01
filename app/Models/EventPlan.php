<?php

namespace App\Models;

use App\Casts\ClockTime;
use App\Enums\EventPlanRole;
use App\Enums\EventPlanSetting;
use App\Models\Concerns\HasPublicUlid;
use App\Services\EventPlans\EventPlanDocumentService;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;

/**
 * A customer's private event plan (WP-6.1, ADR-0008). Only its owner and accepted members may open it; others get
 * a 404 (EventPlanPolicy). The public only ever sees a published snapshot (EventPlanTemplate).
 */
class EventPlan extends Model
{
    use HasPublicUlid, SoftDeletes;

    /** Rows go by foreign key; files do not. A plan is only erased through the model (retention and account purges). */
    protected static function booted(): void
    {
        static::forceDeleted(fn (self $plan) => DB::afterCommit(
            fn () => EventPlanDocumentService::erase(EventPlanDocumentService::folder($plan)),
        ));
    }

    protected function casts(): array
    {
        return [
            'event_date' => 'date',
            'event_time' => ClockTime::class,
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

    /** The business that runs this event for its owner (WP-8.2). @return BelongsTo<Supplier, $this> */
    public function organizer(): BelongsTo
    {
        return $this->belongsTo(Supplier::class, 'organizer_supplier_id')->withTrashed();
    }

    /** Events this user runs for clients of their business. */
    public function scopeForClientsOf(Builder $query, User $user): void
    {
        $query->where('owner_user_id', '!=', $user->id)
            ->whereHas('organizer', fn (Builder $q) => $q->whereHas('members', fn (Builder $m) => $m->whereKey($user->id)));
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

    /** Private files, the latest first. @return HasMany<EventPlanDocument, $this> */
    public function documents(): HasMany
    {
        return $this->hasMany(EventPlanDocument::class)->orderByDesc('id');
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
