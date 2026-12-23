<?php

namespace App\Models;

use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A named group of templates in the Promo Studio library. */
#[Fillable(['slug', 'name', 'description', 'is_active', 'sort_order'])]
class PromoCollection extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'sort_order' => 'integer'];
    }

    /** @return HasMany<PromoTemplate, $this> */
    public function templates(): HasMany
    {
        return $this->hasMany(PromoTemplate::class);
    }
}
