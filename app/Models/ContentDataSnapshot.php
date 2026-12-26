<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** The data behind a post as it was read, with how it was calculated. Never changed: new data is a new row. */
class ContentDataSnapshot extends Model
{
    public const UPDATED_AT = null;

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['payload' => 'array', 'methodology' => 'array'];
    }
}
