<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One private point award for a real supplier action (SupplierPoints). Never updated; never shown publicly. */
class SupplierPointEvent extends Model
{
    public const UPDATED_AT = null;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['occurred_at' => 'datetime', 'week_start' => 'date:Y-m-d', 'points' => 'integer'];
    }
}
