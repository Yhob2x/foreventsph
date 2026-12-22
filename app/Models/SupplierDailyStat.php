<?php

namespace App\Models;

use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;

/** A supplier's profile views, photo views and Messenger opens for one day (WP-2.8). Kept 13 months (AUD-4). */
class SupplierDailyStat extends Model
{
    use Prunable;

    public function prunable(): Builder
    {
        return static::where('stat_date', '<', LocalDate::now()->subMonths(13)->toDateString());
    }
}
