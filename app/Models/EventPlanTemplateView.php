<?php

namespace App\Models;

use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;

/** One visitor's view of one published plan on one day; kept only for de-duplication. */
class EventPlanTemplateView extends Model
{
    use Prunable;

    public const UPDATED_AT = null;

    public function prunable(): Builder
    {
        return static::where('viewed_on', '<', LocalDate::now()->subDays(2)->toDateString());
    }
}
