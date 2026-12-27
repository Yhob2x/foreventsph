<?php

namespace App\Models;

use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;

/** A date a business said it cannot take (BR-097, WP-9.20). No row means "unknown", never "available". */
#[Fillable(['date'])]
class SupplierUnavailableDate extends Model
{
    use Prunable;

    /** How far ahead a business can plan. */
    public const DAYS_AHEAD = 730;

    protected function casts(): array
    {
        return ['date' => 'date:Y-m-d'];
    }

    /** Past dates say nothing to anybody. */
    public function prunable(): Builder
    {
        return static::query()->whereDate('date', '<', LocalDate::now()->subDays(30)->toDateString());
    }
}
