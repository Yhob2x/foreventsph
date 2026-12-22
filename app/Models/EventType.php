<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

/**
 * Admin-managed taxonomy. Rows are deactivated, never deleted (references RESTRICT).
 */
#[Fillable(['name', 'slug', 'is_active', 'sort_order'])]
class EventType extends Model
{
    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    /** @param Builder<EventType> $query */
    public function scopeActive(Builder $query): void
    {
        $query->where('is_active', true)->orderBy('sort_order');
    }

    /** @return BelongsToMany<Supplier, $this> */
    public function suppliers(): BelongsToMany
    {
        return $this->belongsToMany(Supplier::class, 'supplier_event_types');
    }
}
