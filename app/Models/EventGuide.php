<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A planning guide written by an administrator (WP-5.2). Without `published_at` it is a draft. */
#[Fillable(['slug', 'title', 'summary', 'body', 'event_type_id', 'supplier_category_id', 'location_id', 'published_at'])]
class EventGuide extends Model
{
    protected function casts(): array
    {
        return ['published_at' => 'datetime'];
    }

    /** @param Builder<EventGuide> $query */
    public function scopePublished(Builder $query): void
    {
        $query->whereNotNull('published_at');
    }

    /** @return BelongsTo<EventType, $this> */
    public function eventType(): BelongsTo
    {
        return $this->belongsTo(EventType::class);
    }

    /** @return BelongsTo<SupplierCategory, $this> */
    public function category(): BelongsTo
    {
        return $this->belongsTo(SupplierCategory::class, 'supplier_category_id');
    }

    /** @return BelongsTo<Location, $this> */
    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }
}
