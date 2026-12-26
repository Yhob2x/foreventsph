<?php

namespace App\Models;

use App\Enums\PromoRatio;
use Illuminate\Database\Eloquent\Model;

/** One approved picture, a PNG on the private disk. */
class GeneratedContentAsset extends Model
{
    public const UPDATED_AT = null;

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['ratio' => PromoRatio::class];
    }
}
