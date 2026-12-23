<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One frozen place in a published "Best of the month". */
#[Fillable(['portfolio_item_id', 'supplier_id', 'rank', 'appreciations_in_month'])]
class MonthlyRankingEntry extends Model
{
    protected function casts(): array
    {
        return ['rank' => 'integer', 'appreciations_in_month' => 'integer'];
    }

    /** @return BelongsTo<PortfolioItem, $this> */
    public function item(): BelongsTo
    {
        return $this->belongsTo(PortfolioItem::class, 'portfolio_item_id');
    }
}
