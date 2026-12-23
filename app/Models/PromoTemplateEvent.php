<?php

namespace App\Models;

use App\Enums\PromoEventType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One recorded use of a template by a business. Holds no personal data. */
class PromoTemplateEvent extends Model
{
    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return ['type' => PromoEventType::class];
    }

    /** @return BelongsTo<PromoTemplate, $this> */
    public function template(): BelongsTo
    {
        return $this->belongsTo(PromoTemplate::class, 'promo_template_id');
    }
}
