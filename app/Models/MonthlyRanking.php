<?php

namespace App\Models;

use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** "Best of the month": one row per Manila calendar month; entries are frozen when it is published. */
#[Fillable(['month', 'title'])]
class MonthlyRanking extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'excluded_item_ids' => 'array',
            'notified_supplier_ids' => 'array',
            'published_at' => 'datetime',
        ];
    }

    /** @return HasMany<MonthlyRankingEntry, $this> */
    public function entries(): HasMany
    {
        return $this->hasMany(MonthlyRankingEntry::class);
    }
}
