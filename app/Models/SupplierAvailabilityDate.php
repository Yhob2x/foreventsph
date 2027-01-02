<?php

namespace App\Models;

use App\Enums\AvailabilityStatus;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;

/**
 * What a business said about one date (BR-097, WP-9.20, WP-9.50). No row means "not set", never "available".
 * `availability_date` stays a plain Y-m-d string, so every comparison can use the index. `private_notes` and
 * `bookings` (counted only when the business set `events_per_day`, WP-9.51) are for its own team only. `own_status` is what
 * the business itself chose, null when only bookings speak (WP-9.57); `status` is the stricter of the two.
 */
#[Fillable(['availability_date', 'status', 'private_notes'])]
class SupplierAvailabilityDate extends Model
{
    use Prunable;

    /** How far ahead a business can plan. */
    public const DAYS_AHEAD = 730;

    protected function casts(): array
    {
        return ['status' => AvailabilityStatus::class, 'own_status' => AvailabilityStatus::class, 'bookings' => 'integer'];
    }

    /** Past dates say nothing to anybody. */
    public function prunable(): Builder
    {
        return static::query()->where('availability_date', '<', LocalDate::now()->subDays(30)->toDateString());
    }
}
