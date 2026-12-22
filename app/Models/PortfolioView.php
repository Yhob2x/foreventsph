<?php

namespace App\Models;

use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;

/** One visitor's view of one photo on one day (WP-2.3); kept only for de-duplication. */
class PortfolioView extends Model
{
    use Prunable;

    public const UPDATED_AT = null;

    public function prunable(): Builder
    {
        return static::where('viewed_on', '<', LocalDate::now()->subDays(2)->toDateString());
    }
}
