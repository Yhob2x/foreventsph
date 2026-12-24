<?php

namespace App\Models;

use App\Enums\EventPlanVisibility;
use App\Enums\UserStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * The published side of a plan. The listing columns repeat the live version, so Discover needs no snapshot.
 * Nothing here is read from the private plan after publishing.
 */
class EventPlanTemplate extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'visibility' => EventPlanVisibility::class,
            'guest_count' => 'integer',
            'budget_total' => 'decimal:2',
            'supplier_category_count' => 'integer',
            'copies_count' => 'integer',
            'views_count' => 'integer',
            'published_at' => 'datetime',
            'hidden_at' => 'datetime',
        ];
    }

    /** Anyone with the link may open and copy it: live, not hidden by an admin, creator's account active. */
    public function scopeViewable(Builder $query): void
    {
        $query->where('event_plan_templates.visibility', '!=', EventPlanVisibility::Private)
            ->whereNotNull('event_plan_templates.live_version_id')
            ->whereNull('event_plan_templates.hidden_at')
            ->whereHas('owner', fn (Builder $q) => $q->where('users.status', UserStatus::Active)->whereNull('users.deleted_at'));
    }

    /** What Discover Event Plans lists. */
    public function scopeListed(Builder $query): void
    {
        $query->viewable()->where('event_plan_templates.visibility', EventPlanVisibility::Public);
    }

    /** @return BelongsTo<User, $this> */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_user_id')->withTrashed();
    }

    /** @return BelongsTo<EventPlan, $this> */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(EventPlan::class, 'event_plan_id')->withTrashed();
    }

    /** @return HasMany<EventPlanTemplateVersion, $this> */
    public function versions(): HasMany
    {
        return $this->hasMany(EventPlanTemplateVersion::class)->orderByDesc('version');
    }

    /** @return BelongsTo<EventPlanTemplateVersion, $this> */
    public function liveVersion(): BelongsTo
    {
        return $this->belongsTo(EventPlanTemplateVersion::class, 'live_version_id');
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

    /** @return BelongsTo<PortfolioItem, $this> */
    public function coverItem(): BelongsTo
    {
        return $this->belongsTo(PortfolioItem::class, 'cover_portfolio_item_id');
    }

    /** @return HasMany<ContentReport, $this> */
    public function reports(): HasMany
    {
        return $this->hasMany(ContentReport::class);
    }
}
