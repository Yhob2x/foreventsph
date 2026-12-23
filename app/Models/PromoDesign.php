<?php

namespace App\Models;

use App\Enums\PromoRatio;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A supplier's saved design: the template and what they typed and chose. The picture is drawn again each time, so
 * it always shows the current business details and never a photo that has since been hidden.
 */
#[Fillable(['name', 'ratio', 'content'])]
class PromoDesign extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return ['ratio' => PromoRatio::class, 'content' => 'array'];
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<PromoTemplate, $this> */
    public function template(): BelongsTo
    {
        return $this->belongsTo(PromoTemplate::class, 'promo_template_id');
    }
}
